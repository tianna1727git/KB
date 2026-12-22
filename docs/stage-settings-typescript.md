# Payo Stage设置页与TypeScript修复

基线：7e85567ac73d86065cadae675d4536c89ab08ac7，对应服务器`/home/ubuntu/payo-staging/kb`。只更新Payo Stage，不更新PMI、正式站点或网关。

## 改动

- 保留现有五个设置Tab与石墨色界面，统一服务卡片、表单宽度、字号、间距、按钮及状态。
- 模型服务与名称双列，移动端单列；密钥说明、测试授权、连接结果分层展示。
- MinerU折叠卡片和百度API配置沿用同一布局。
- 修复API响应对象类型、集合推断、异步轮询空值、重复platform字段，以及SEO导入的可空对象访问。保留strict设置，新增`npm run typecheck`。

## 验证与限制

- TypeScript严格检查、生产构建通过。
- 关键词研究、业务适配、写作Brief、字段分类、模型设置、MinerU、登录/网关、文稿修改等专项测试通过，外部模型/供应商均为模拟响应。
- 本地隔离预览已检查Settings页、表单和导航，不读取服务器密钥或业务数据。
- 全量回归并未全部通过。未修改基线也复现公众号账号识别、API知识整理，以及旧文章测试未满足当前FAQ要求等失败：content-workbench、integration、api-ingestion、insights、offline、title-flow、publishing、api-integration。这些失败不通过放宽校验或改写测试来掩盖，后续需独立处理。不能把本次报告称为“全量测试通过”。

## 部署

使用`scripts/deploy-payo-stage-ui.sh`，传入本次审核的完整提交SHA。脚本校验服务目录、当前基线和本地改动，在独立worktree中复用依赖，执行typecheck和build；成功后保留原wrangler.stage.json、备份dist并只重启payo-stage-kb。

数据目录、服务器secrets、登录账号、Nginx和PMI均不修改，不执行SQL或数据库迁移。服务器基线或配置发生变化时停止；替换后健康检查失败会恢复原代码和构建。服务重启会短暂中断正在进行的请求，请等待现有任务完成后执行。

本地构建通过与GitHub提交不代表服务器部署已经完成。必须看到部署脚本成功输出，并在Stage登录检查设置页，才可确认上线。


## Innatia全站样式修正

后续基线为f5e339e28bee0c894f9ad7aea5243b18a7f35244。Settings原来仍在旧pencil-shell下，服务卡片局部样式未能统一侧栏、字体和控件。本次将整个Settings视图接入WritingHome共享框架，覆盖Sources、Persona、Fields、Agents、Settings五个页签。保留原有设置状态、请求与保存逻辑，使用Innatiа中性灰表面、系统字体、黑色主按钮和一致的焦点样式，清除设置视图的旧手绘覆盖。Sidebar在Settings页保持设置入口高亮，不让主菜单滑块错误显示在Inna下。

本次专项验证：严格TypeScript、生产构建、model-settings、MinerU、material-categories、single-origin均通过。浏览器在本地隔离预览检查五个页签、共享侧栏、模型表单和分类编辑器；未发起实际供应商调用，未改线上配置。全量回归的历史限制仍如上所述。


## 设置入口与Sources排版精简

基线f58a5e123a8efffcee3769336c43e4055d91d288。左侧Settings改为单击直达，移除Workspace settings与Agents二级菜单，Agents继续从页签进入。移除页签上方的Settings标题与说明。Sources采集连接区统一24px内边距（窄屏18px）、15px小标题、13px说明及12px状态文本；标题图标、连接状态图标与文字对齐；密钥字段有可见标签并铺满剩余宽度，窄屏按钮另起一行。密钥保存、已有来源、采集请求均沿用原逻辑。

本地严格类型与生产构建通过，浏览器检查Settings直达、页面标题移除、采集表单排版及侧栏展开/收起；未触发供应商调用或修改线上数据。
