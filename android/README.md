# 见价 Android

安装包由 Java 原生 Activity、WebView、系统图片选择器及适配的分享入口组成。正式发布的应用连接 https://jianjia-biji.netlify.app/ 。

## Android Studio

- JDK 17
- Android SDK 35
- Android Gradle Plugin 8.7.3
- 最低 Android API 24

在 Android Studio 打开本目录并进行 Gradle Sync。连接 Android 设备或启动模拟器，运行 app 模块。也可以在具备 Android SDK 的 Windows 环境调用 `build-apk.ps1`，为指定的签名证书编译安装包。

## Windows 命令行

以下命令采用安装路径示例，需要将路径换成本机的 SDK、JDK 和自有签名文件。

```powershell
.\build-apk.ps1 -SdkPlatform "C:\Android\Sdk\platforms\android-35" `
  -BuildTools "C:\Android\Sdk\build-tools\35.0.0" `
  -Jdk "C:\Java\jdk-17" `
  -Keystore "C:\private\release.p12" `
  -PasswordFile "C:\private\release.password"
```

脚本在 app/build/manual 生成 APK。密码文件应包含密钥库密码的第一行，PKCS12 密钥使用相同密码。不要将签名私钥或密码提交到 GitHub。未来同一应用 ID 的升级需要使用相同的签名证书。

## 图片和链接

应用通过系统选择器读取用户选中的图片，支持系统分享的单张图片。网页导入流程会询问使用在线识图或设备识图。网页的主图对照和各平台报价需要联网。外部 HTTPS 商品链接交给系统浏览器或对应应用处理。

## 当前验证

Android 1.0.0 已通过 SDK 35 编译、签名验证与包结构检查。完整应用操作仍需要 Android 真机或模拟器执行安装、首次启动、相册导入、系统分享、联网比价及购买跳转测试。网页识图评测和 iPhone WebKit 流程记录见仓库 docs 目录。
