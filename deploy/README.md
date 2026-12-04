# 腾讯云部署

- 网址：<https://njzfly.wystudio.zone/>
- 主机：`111.231.6.133`；本机 SSH 别名：`ubuntu-gj-sh`
- 网站根目录：`/var/www/njzfly/current`，指向 `releases/` 中一个完整版本
- Nginx：`/etc/nginx/sites-available/njzfly`，由同名 `sites-enabled` 软链接启用
- DNSPod：`wystudio.zone` 下 `njzfly` 的 A 记录指向服务器，TTL 为600秒

## 更新代码

```bash
npm ci
npm test
npm run deploy
```

发布脚本会检查类型、构建、上传到新的版本目录，最后原子切换 `current`。服务器文件由 root 所有，Nginx 只读。脚本不会修改 Nginx 或其他网站；GitHub Actions 仅做检查和归档，不保存本机 SSH 私钥。

## 小红书小工具上传包

运行 `npm run package:xhs`，生成 `dist-xhs/njz-fly-xiaohongshu.zip`。ZIP 根目录有 `index.html`，引用包内的经典脚本和样式。构建只包含五首歌，并按字节核对 ZIP 与解压后文件均小于 10 MB。由于平台允许的包内文件类型未列出 M4A，现有音频以本地 Data URI 随脚本交付。请在平台模拟器及手机 App 确认音乐、排行榜授权和战报笔记。Web 版点击「分享战报」时，支持图片分享的触屏浏览器打开系统分享面板，其他浏览器下载 PNG。首页提供「赞赏」。小红书版点击「分享战报」用同一套竖图和本局成绩打开发笔记页，由玩家编辑和发布，首页隐藏 Web 赞赏入口。

榜位按 1 至 5 依次对应 Supernatural、Ditto、Attention、All I Want for Christmas Is You、Last Christmas。榜位在 `components/songLibrary.ts` 中维护。平台开通排行榜内测权限并在上传时勾选用户头像昵称授权后，结算可显示本曲周榜。Web 部署继续使用标准构建，曲库保留八首，结算与分享图的歌曲行只显示歌名。

## 回滚

先用 `ssh ubuntu-gj-sh 'ls -1 /var/www/njzfly/releases'` 找到所需版本。将 `current` 切换到选中的完整版本即可，Nginx无需重启；不要删除仍可能被浏览器使用的旧版本。

## HTTPS 与续期

证书路径为 `/etc/letsencrypt/live/njzfly.wystudio.zone/`，Certbot使用 `/var/www/letsencrypt` 的 HTTP 验证路径。80端口仅保留验证路径，其余请求跳转HTTPS。

现有 `certbot.timer` 定时续期；服务器已有的全局 deploy hook 在证书更新后执行 `nginx -t` 并 reload。可单独验证本网站续期：

```bash
ssh ubuntu-gj-sh 'sudo certbot renew --cert-name njzfly.wystudio.zone --dry-run --run-deploy-hooks'
```

Nginx配置模板见 [njzfly.nginx](njzfly.nginx)。首次启用前必须已有证书和 `current` 软链接；替换配置后先 `sudo nginx -t`，成功后再 reload。
