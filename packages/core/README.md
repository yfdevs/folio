# @folio/core

不依赖 React、UI 或应用代码的共享领域层。根入口提供工作空间标识、文档元数据和权限类型；`@folio/core/sheet` 提供工作簿转换、旧格式初始化和表格协议类型。

| 文件                     | 职责                               |
| ------------------------ | ---------------------------------- |
| `src/document.ts`        | 文档元数据与权限类型               |
| `src/identity.ts`        | 工作空间标识                       |
| `src/sheet/index.ts`     | 表格公开入口、Yjs 旧格式适配       |
| `src/sheet/contracts.ts` | 表格快照、样式、操作与冲突协议类型 |
| `src/sheet/history.ts`   | 版本历史、单元格历史与命名范围类型 |

协议类型以 `export type` 暴露，不引入 UI 运行时代码。未来工具进入自己的领域目录，避免扩充通用入口。依赖边界由 `tests/architecture.test.ts` 保护，详见 [架构规范](../../docs/architecture.md)。
