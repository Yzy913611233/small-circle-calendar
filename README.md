# 小圈日历

面向固定好友小圈的共享日历与生活打卡 App 原型，使用 Expo、React Native 和 TypeScript 开发，可运行在网页、Android 和 iOS。

## 当前功能

- 月历自动定位今天，并突出显示当天
- A、B、C、D 四位用户及各自专属颜色
- 不同用户颜色汇聚成故事时间线
- 共同打卡卡片：一次共同活动只创建一张卡片，可选择 A、B、C、D 本次参与人
- 打卡详情：所有用户都能在同一张卡片下添加自己的评价、文字和照片
- 每位用户在同一张卡片下只保留一条自己的记录，可编辑或删除
- 创建人可修改卡片标题、日期、地点、分类、共同照片和参与人，也可删除整张卡片
- 发布打卡：自定义标题、分类、地址、照片和参与人
- 打卡分类：美食、住宿、娱乐
- 好友评价：夯、NPC、拉；评价会显示评价人的颜色
- 个人页展示打卡记录、好友色条和快捷功能
- 一致评价清单：当当前小圈所有用户都评价且全部为“夯”或全部为“拉”时，进入对应清单
- 四人麻将计分：自己支付分数、自由输入分值、流水记录、结束牌局及历史总分
- 数据在当前设备本地保存

## 本地运行

需要安装 Node.js 18 或更高版本。

```powershell
npm install
npm run web
```

网页默认由 Expo 输出本地地址。Android 或 iOS 调试可运行：

```powershell
npm run android
npm run ios
```

## 检查与导出

```powershell
npm run typecheck
npm run build:web
npm run build:github-pages
```

网页构建结果位于 `dist` 目录，可上传到支持静态网站的托管平台。

## GitHub Pages 部署

当前仓库可使用 `gh-pages` 分支部署，不依赖 GitHub Actions。

本地构建：

```powershell
npm run build:github-pages
```

将 `dist` 目录内容发布到仓库的 `gh-pages` 分支后，在 GitHub 仓库设置里选择：

```text
Settings -> Pages -> Source: Deploy from a branch -> Branch: gh-pages / root
```

发布完成后，链接通常是：

```text
https://你的用户名.github.io/仓库名/
```

## 当前限制

- 目前使用本地存储，同一台设备上的操作会立即更新。
- 不同用户、不同手机之间还没有实时同步。
- 登录、邀请好友、云端照片存储和服务端权限尚未接入。
- `supabase/migrations` 已包含共享日历基础表结构，但还需要 Supabase 项目凭据和客户端接入才能启用。
- 微信小程序需要单独迁移页面组件和微信接口，不能直接把 Expo 网页包原样发布为小程序。

## 建议上线顺序

1. 先把 Web 版部署为可安装的 PWA，方便通过链接体验。
2. 接入用户登录、云数据库、照片存储和实时订阅。
3. 再打包 Android APK；iOS 版本需要 Apple Developer 签名。
4. 确认核心交互稳定后，再决定是否维护独立微信小程序版本。

详细架构与云端实施边界见 `docs/architecture.md`。
