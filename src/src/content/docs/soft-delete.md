---
title: 软删除支持
description: 了解 MiCake 的软删除功能，实现逻辑删除而非物理删除，便于数据恢复和审计
---

MiCake 提供了软删除功能，允许您标记数据为已删除而不是真正从数据库中删除，便于数据恢复和审计。

## 什么是软删除？

软删除（Soft Delete）是一种逻辑删除方式，不会真正从数据库中删除记录，而是通过一个标记字段（如 `IsDeleted`）来标识该记录已被删除。

**优点：**
- 数据可恢复
- 保留完整的数据历史
- 便于审计和追踪
- 满足某些行业的数据保留要求

## 启用软删除

:::note
软删除功能需要在配置中显式启用，默认情况下是关闭的。
:::

### 配置软删除

使用 `UseAudit` 方法启用软删除功能：

```csharp
// 使用 AddMiCakeWithDefault
services.AddMiCakeWithDefault<MyAppModule, MyDbContext>(options =>
{
    options.AuditConfig = audit =>
    {
        audit.UseSoftDeletion = true;  // 启用软删除
    };
});

// 或使用 Builder 方式
var builder = services.AddMiCake<MyAppModule>();
builder.UseEFCore<MyDbContext>();
builder.UseAudit(opts => 
{
    opts.UseSoftDeletion = true;  // 启用软删除
});
```

### 实现软删除接口

实现 `ISoftDeletable` 接口：

```csharp
using MiCake.Audit.SoftDeletion;

public class Product : AggregateRoot<int>, ISoftDeletable
{
    public string Name { get; private set; }
    public decimal Price { get; private set; }
    
    // 软删除标记
    public bool IsDeleted { get; set; }

    private Product() { }

    public static Product Create(string name, decimal price)
    {
        return new Product
        {
            Name = name,
            Price = price,
            IsDeleted = false // 默认未删除
        };
    }
}
```

### 结合审计功能

可以同时使用软删除和审计功能：

```csharp
using MiCake.Audit;
using MiCake.Audit.SoftDeletion;

// 使用组合接口
public class Order : AggregateRoot<int>, IAuditableWithSoftDeletion
{
    public string OrderNumber { get; private set; }
    
    // 审计字段
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    
    // 软删除字段
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }

    private Order() { }
}

// 或分别实现
public class Product : AggregateRoot<int>, IHasAuditTimestamps, ISoftDeletable
{
    public string Name { get; private set; }
    
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public bool IsDeleted { get; set; }
}
```

### 记录删除时间

实现 `IHasDeletedAt` 接口可以记录删除时间：

```csharp
using MiCake.Audit.SoftDeletion;

public class Article : AggregateRoot<int>, ISoftDeletable, IHasDeletedAt
{
    public string Title { get; private set; }
    public string Content { get; private set; }
    
    // 软删除标记
    public bool IsDeleted { get; set; }
    
    // 删除时间
    public DateTime? DeletedAt { get; set; }
}
```

## 软删除操作

### 删除实体

```csharp
[HttpDelete("{id}")]
public async Task<IActionResult> DeleteProduct(int id)
{
    var product = await _productRepository.FindAsync(id);
    if (product == null)
        return NotFound();

    // 软删除（不会真正删除）
    await _productRepository.DeleteAsync(product);

    // 提交工作单元（ASP.NET Core 场景由请求边界自动提交）
    await _unitOfWork.CommitAsync();

    // 数据库中 IsDeleted 字段会被设置为 true
    // 如果实现了 IHasDeletedAt，DeletedAt 会被设置为当前时间

    return Ok();
}
```

### 查询过滤

MiCake 会自动过滤已软删除的数据：

```csharp
// 自动过滤已删除的产品
public async Task<List<Product>> GetAllProducts()
{
    // 只返回 IsDeleted = false 的产品
    return await _productRepository.Query()
        .ToListAsync();
}

// 查询指定产品
public async Task<Product?> GetProduct(int id)
{
    // 只有未删除的产品才能被查到
    return await _productRepository.FindAsync(id);
}
```

## 工作原理

### DbContext 配置

软删除的查询过滤器由 MiCake 的 EF Core 模型约定安装。继承 `MiCakeDbContext` 即可，基类的 `OnModelCreating` 已经应用了 MiCake 约定：

```csharp
using MiCake.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

public class MyDbContext : MiCakeDbContext
{
    public DbSet<Product> Products { get; set; }
    public DbSet<Order> Orders { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        
        // MiCakeDbContext 的基类实现已应用 MiCake 约定，无需重复调用
    }
}
```

:::tip
查询过滤器只在启用软删除（`UseSoftDeletion = true`）时安装。未启用时 MiCake 不添加过滤器，删除也不会被转换。
:::

:::caution
过滤器只负责隐藏行。把删除转换成软删除是**同一个开关**的一部分：未启用 `UseSoftDeletion` 时，`Remove` 后保存会**物理删除**该行。此时若仍需保留数据，请自行设置 `IsDeleted = true`，不要在 UoW 内调用 `Remove`。
:::

### 命名查询过滤器

启用软删除后，实现了 `ISoftDeletable` 的实体会得到一个**命名**查询过滤器，名称由 `MiCakeQueryFilterNames.SoftDelete` 常量给出（值为 `"MiCake.SoftDelete"`）：

```csharp
// MiCake 内部实现（无需手动添加）
modelBuilder.Entity<Product>()
    .HasQueryFilter(MiCakeQueryFilterNames.SoftDelete, e => !e.IsDeleted);
```

命名过滤器带来两个能力：

- **精确绕过**：只跳过软删除过滤器，其他命名过滤器（例如租户过滤器）仍然生效
- **可替换**：以同名过滤器覆盖 MiCake 的默认规则

```csharp
// 只跳过软删除过滤器
var all = await context.Products
    .IgnoreQueryFilters([MiCakeQueryFilterNames.SoftDelete])
    .ToListAsync();
```

### 自己添加的查询过滤器必须命名

EF Core 不允许同一实体类型混用匿名与命名查询过滤器，因此为可软删除实体添加的自定义过滤器必须带名称：

```csharp
// 迁移前：匿名过滤器
modelBuilder.Entity<User>().HasQueryFilter(u => !u.IsDeleted);
modelBuilder.Entity<User>().HasQueryFilter(u => u.TenantId == tenantId);

// 迁移后：命名过滤器；启用软删除时删掉软删除那一行，由 MiCake 提供
modelBuilder.Entity<User>().HasQueryFilter(MiCakeQueryFilterNames.SoftDelete, u => !u.IsDeleted);
modelBuilder.Entity<User>().HasQueryFilter("App.Tenant", u => u.TenantId == tenantId);
```

具体表现取决于配置位置：

| 匿名过滤器配置位置 | 结果 |
|---|---|
| 在 MiCake 约定之前（如 `base.OnModelCreating` 之前） | 构建模型时抛出 `MiCakeConventionException`，异常中带有实体类型 |
| 在 MiCake 约定之后（如 `base.OnModelCreating` 之后） | 由你自己的 `OnModelCreating` 代码触发 EF Core 的 `InvalidOperationException` |

### 继承层次

EF Core 只接受在根实体类型上配置的过滤器。MiCake 会把过滤器施加到根类型，派生类型自动继承；即使根类型本身不是 MiCake 实体类型也是如此。若只有派生类型实现 `ISoftDeletable` 而根类型没有，构建模型时抛出 `MiCakeConventionException`。

### 约定诊断

约定相关的问题统一记录在日志类别 `MiCake.EntityFrameworkCore.Conventions` 下：

- 约定执行时抛出异常会记录为警告并继续构建模型；`MiCakeConventionException` 除外，它总是使构建失败
- 在 MiCake 应用启动之前构建的模型没有约定引擎，约定（包括软删除过滤器）会被跳过并记录一条警告
- `dotnet ef` 通常不会启动 MiCake 应用，因此设计时该消息以 Debug 级别记录。内置约定不改变迁移，只有会改动表结构的自定义约定才会被工具跳过

使用 `AddDbContext` 注册的上下文，日志会进入应用的日志管道；直接创建的 `DbContext` 没有日志工厂时无处记录，可显式传入：`modelBuilder.UseMiCakeConventions(loggerFactory)`。

## 软删除最佳实践

### 1. 对重要数据启用软删除

```csharp
// ✅ 重要数据启用软删除
public class Order : AggregateRoot<int>, ISoftDeletable
{
    public bool IsDeleted { get; set; }
}

public class Customer : AggregateRoot<int>, ISoftDeletable
{
    public bool IsDeleted { get; set; }
}

// ⚠️ 日志等临时数据可以不使用软删除
public class ApplicationLog : Entity<int>
{
    // 不实现 ISoftDeletable，可以直接删除
}
```

### 2. 记录删除时间和删除人

```csharp
public interface IHasFullDeletion : ISoftDeletable, IHasDeletedAt
{
    int? DeleterId { get; set; }
}

public class Order : AggregateRoot<int>, IHasFullDeletion
{
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }
    public int? DeleterId { get; set; }
}
```

### 3. 级联软删除

处理关联实体的软删除：

```csharp
public class Order : AggregateRoot<int>, ISoftDeletable
{
    private readonly List<OrderItem> _items = new();
    
    public bool IsDeleted { get; set; }
    public IReadOnlyCollection<OrderItem> Items => _items.AsReadOnly();

    public void SoftDelete()
    {
        IsDeleted = true;
        
        // 级联软删除订单项
        foreach (var item in _items)
        {
            item.IsDeleted = true;
        }
    }
}

public class OrderItem : Entity<int>, ISoftDeletable
{
    public bool IsDeleted { get; set; }
}
```

### 4. 唯一性约束处理

对于有唯一性约束的字段，软删除后可能需要特殊处理：

```csharp
public class User : AggregateRoot<int>, ISoftDeletable
{
    public string Email { get; private set; }
    public bool IsDeleted { get; set; }

    // 在 DbContext 中配置唯一索引
}

protected override void OnModelCreating(ModelBuilder modelBuilder)
{
    base.OnModelCreating(modelBuilder);

    // 方式 1：唯一索引包含 IsDeleted 字段
    modelBuilder.Entity<User>()
        .HasIndex(e => new { e.Email, e.IsDeleted })
        .IsUnique();

    // 方式 2：使用过滤的唯一索引（SQL Server）
    modelBuilder.Entity<User>()
        .HasIndex(e => e.Email)
        .IsUnique()
        .HasFilter("[IsDeleted] = 0");
}
```

### 5. 定期清理

定期清理长时间软删除的数据：

```csharp
public class DataCleanupService
{
    private readonly MyDbContext _dbContext;

    // 清理 30 天前软删除的数据
    public async Task CleanupOldDeletedData()
    {
        var thirtyDaysAgo = DateTime.UtcNow.AddDays(-30);

        var oldDeletedProducts = await _dbContext.Products
            .IgnoreQueryFilters()
            .Where(p => p.IsDeleted && p.DeletedAt < thirtyDaysAgo)
            .ToListAsync();

        _dbContext.Products.RemoveRange(oldDeletedProducts);
        await _dbContext.SaveChangesAsync();
    }
}
```

:::note
示例直接使用 `DbContext.SaveChangesAsync()`（绕过仓储/UoW）。无 UoW 的直接 `DbContext` 写入按原生 EF Core 语义**放行**（隐式事务，无回滚/生命周期保证）；需要事务保证时请使用环境工作单元或 `IStandaloneUnitOfWorkExecutor`。
:::


## 注意事项

1. **启用软删除**：软删除功能需要在配置中显式启用（`UseSoftDeletion = true`）
2. **查询过滤**：软删除的数据默认不会出现在查询结果中
3. **显式包含**：使用 `IgnoreQueryFilters([MiCakeQueryFilterNames.SoftDelete])` 只跳过软删除过滤器，`IgnoreQueryFilters()` 则跳过全部过滤器
4. **唯一约束**：注意处理唯一性约束字段
5. **级联删除**：考虑关联实体的软删除处理
6. **定期清理**：建立定期清理机制，避免数据库膨胀
7. **权限控制**：恢复和永久删除操作应该有适当的权限控制
8. **约定配置**：继承 `MiCakeDbContext` 即可获得软删除过滤器；只有自定义的 `DbContext` 需要在 `OnModelCreating` 中调用 `modelBuilder.UseMiCakeConventions()`

## 软删除接口对照表

| 接口 | 字段 | 说明 |
|------|------|------|
| `ISoftDeletable` | `bool IsDeleted` | 软删除标记 |
| `IHasDeletedAt` | `DateTime? DeletedAt` | 删除时间 |
| `IAuditableWithSoftDeletion` | 组合审计和软删除 | 包含 `CreatedAt`、`UpdatedAt`、`IsDeleted`、`DeletedAt` |

## 小结

MiCake 软删除功能特点：

- **逻辑删除**：标记删除而非物理删除，数据可恢复
- **配置简单**：实现接口并启用配置即可使用
- **自动过滤**：查询时自动过滤已删除数据
- **灵活控制**：可以使用 `IgnoreQueryFilters([MiCakeQueryFilterNames.SoftDelete])` 只跳过软删除过滤器
- **审计集成**：与审计功能完美集成，记录删除时间
- **命名过滤器**：过滤器名称由 `MiCakeQueryFilterNames.SoftDelete` 公开，便于精确绕过与替换

核心步骤：
1. 在配置中启用：`opts.UseSoftDeletion = true`（同时决定是否安装过滤器、是否把删除转为软删除）
2. 实体实现接口：`ISoftDeletable` 或 `IAuditableWithSoftDeletion`
3. DbContext 继承 `MiCakeDbContext`（自定义上下文则调用 `modelBuilder.UseMiCakeConventions()`）
4. 使用 Repository 正常操作，软删除自动生效
