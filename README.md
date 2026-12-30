# Small Device Web Control Demo

[![PayPalで開発を支援する](https://www.paypalobjects.com/en_US/i/btn/btn_donateCC_LG.gif)](https://paypal.me/okako1124)

小型の組み込みLinux装置へ載せるWeb UIの最小サンプルです。

ブラウザのjQuery／AjaxからPHP APIへ要求を送り、PHPの`exec()`がC製コンソールプログラム`device_ctl`を呼びます。実ハードウェアの代わりに、`/tmp`の状態ファイルを模擬装置として使います。

## バージョン・検証情報

| 項目 | 内容 |
|---|---|
| バージョン | v0.1.0（初回ソース固定版） |
| 基準 | [公開済みコードのコミット](https://github.com/okakousuke/embedded-web-control-demo/tree/54707b7e85be085a1a09b0a437d4c4cab2c06146) |
| 動作環境 | Linux（WindowsはWSL等）、C11、make、PHP。lighttpdは任意。 |
| 再現・使い方 | 下記「前提／すぐ試す／C製コマンドを単体で試す」を参照 |
| 確認範囲 | 既存READMEに模擬装置の再現手順とテスト手順を記載 |
| 未確認・制約 | ローカルの学習用サンプル。実ハードウェア・一般公開向け運用は未確認。 |
| ライセンス | [MIT License](LICENSE) |

このタグは公開済みソースを固定するものです。版固定時は README のみ更新し、コード・試験ファイルを変更していません。既存の確認記録と未確認事項を区別し、今回の版固定時に新規試験は実施していません。

## 構成

```text
Browser (jQuery)
  -> Ajax / HTTP
lighttpd + php-cgi
  -> PHP exec()
device_ctl (C)
  -> /tmp/embedded-web-control-demo.state
```

AjaxがCを直接起動するわけではありません。HTTPを受けたPHPが、許可済みの操作だけをC製コマンドへ変換します。

## 前提

- Linux
- C11コンパイラ
- make
- PHP（`exec()`が利用できること）
- lighttpdを使う場合はlighttpdとphp-cgi
- jQuery取得時のみcurlまたはwget

このサンプルはLinuxの`flock()`と`fsync()`を使います。WindowsのネイティブGCC（MinGW／MSYS2）ではそのままビルドできないため、Windowsで試す場合はWSLなどのLinux環境を使ってください。

BusyBoxはLinuxカーネルやディストリビューションそのものではありません。組み込み環境では、LinuxカーネルとBusyBox中心のrootfsへ、lighttpd、php-cgi、このサンプルを追加する想定です。

## すぐ試す

```sh
make setup
make test
php -S 127.0.0.1:8080 -t www
```

ブラウザで`http://127.0.0.1:8080/`を開きます。

`make setup`はCプログラムをビルドし、公式CDNからjQueryを`www/vendor/`へ取得します。組み込み機器では、取得済みファイルをrootfsへ同梱してください。

## C製コマンドを単体で試す

```sh
./bin/device_ctl status
./bin/device_ctl set-level 42
./bin/device_ctl start
./bin/device_ctl stop
```

正常時は、次のようなJSONを標準出力へ返します。

```json
{"ok":true,"running":false,"level":42,"updated_at":1785945600}
```

PHPは終了コードとJSONの両方を確認します。

## lighttpdで動かす

1. リポジトリ一式を`/opt/embedded-web-control-demo`へ配置します。
2. `make setup`で`bin/device_ctl`とjQueryを用意します。
3. `deploy/lighttpd.conf.example`の`php-cgi`パスを実機へ合わせます。
4. 同じ一般ユーザーで、次を実行します。

```sh
lighttpd -D -f deploy/lighttpd.conf.example
```

サンプル設定は`127.0.0.1:8080`だけで待ち受けます。別PCから確認するときは、信頼できる試験LANに限定したうえで`server.bind`を実機の管理IPへ変更します。

## 実ハードウェアへ置き換える場所

公開サンプルで差し替えるのは`native/device_ctl.c`の状態読み書き部分です。

- デバイスファイルの`read`／`write`
- `ioctl`
- FPGA／ASICのレジスタ操作
- 別プロセスとのIPC

Web側へレジスタアドレスや任意コマンドを公開せず、`status`、`start`、`stop`、`set-level`のような装置機能の言葉を維持します。

## 安全上の制約

このデモには、次の機能がありません。

- 認証
- TLS
- CSRF対策
- セッション管理
- 操作監査ログ
- C処理の強制タイムアウト

インターネットへ公開したり、そのまま製品へ組み込んだりしないでください。

PHPは操作名をホワイトリストで固定し、数値を0～100へ制限しています。Ajaxから受け取った文字列を、そのままシェルコマンドへ連結するAPIは用意していません。

HTTPメソッドもAPI側で検証します。状態取得の`status`はGETだけ、状態を変更する`start`、`stop`、`set_level`はPOSTだけを受け付け、組み合わせが違う場合は`405 Method Not Allowed`を返します。

## ライセンス

このサンプルはMIT Licenseです。jQueryはjQuery FoundationによるMIT Licenseのソフトウェアです。
