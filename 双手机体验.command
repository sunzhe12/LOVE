#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'if(+process.versions.node.split(".")[0]<24)process.exit(1)'; then
  echo '请先安装 Node.js 24 或更新版本。'
  exit 1
fi
echo '请只在可信的 Wi-Fi 环境中体验。关闭此窗口或按 Control+C 后清空双人测试数据。'
exec node scripts/phone.mjs --show
