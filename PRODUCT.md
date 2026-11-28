# Folio

面向多人协作的 TypeScript 工作台，采用 Vite+ 和 pnpm workspace。应用分为 apps/web 与 apps/server；packages/ui 管理共享组件、主题和各工具界面，packages/core 管理公共能力，并通过 core/sheet 隔离表格逻辑。当前工具为电子表格，未来按功能增添文档和幻灯片。

通过房间链接共同编辑；当前为可信网络原型，没有真实身份和访问控制。数据保存在根目录 data。原版 UI 的 XLSX、公式、格式、图表和基础协作通过独立 TS 接口适配；高级企业功能需要原版服务。上游许可与来源记录必须保留。

产品界面仅使用中文，不提供语言切换。共享 UI 使用自定义控件、Tailwind CSS 与 Material Symbols Rounded。

程序接入使用 `/api/v1/rooms/{room}`，支持按地址的范围、二维数据、记录 CRUD、分页和版本管理；`packages/client` 是独立的零运行时依赖客户端。UI 与外部程序共用保存和冲突检查逻辑，当前仍为可信内网原型。
