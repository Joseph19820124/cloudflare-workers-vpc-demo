#!/bin/bash
# cloudflared 手动安装脚本
# 在已有 EC2 实例上安装 cloudflared

set -e

# 检测架构
ARCH=$(uname -m)
case $ARCH in
  x86_64)
    CLOUDFLARED_URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
    ;;
  aarch64)
    CLOUDFLARED_URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64"
    ;;
  *)
    echo "Unsupported architecture: $ARCH"
    exit 1
    ;;
esac

echo "=== Cloudflared 安装脚本 ==="
echo "架构: $ARCH"

# 检查是否提供了 token
if [ -z "$1" ]; then
  echo ""
  echo "用法: $0 <CLOUDFLARE_TUNNEL_TOKEN>"
  echo ""
  echo "获取 Token 的步骤:"
  echo "1. 登录 Cloudflare Dashboard"
  echo "2. 进入 Zero Trust > Networks > Tunnels"
  echo "3. 创建新 Tunnel，选择 'Cloudflared' 连接方式"
  echo "4. 复制 Token"
  exit 1
fi

TUNNEL_TOKEN="$1"

echo ""
echo "1. 下载 cloudflared..."
sudo curl -L "$CLOUDFLARED_URL" -o /usr/local/bin/cloudflared
sudo chmod +x /usr/local/bin/cloudflared

echo "2. 验证安装..."
cloudflared --version

echo "3. 创建 systemd 服务..."
sudo tee /etc/systemd/system/cloudflared.service > /dev/null << EOF
[Unit]
Description=Cloudflare Tunnel
After=network.target

[Service]
Type=simple
User=root
ExecStart=/usr/local/bin/cloudflared tunnel run --token $TUNNEL_TOKEN
Restart=always
RestartSec=5
Environment=TUNNEL_LOGLEVEL=info

[Install]
WantedBy=multi-user.target
EOF

echo "4. 启动服务..."
sudo systemctl daemon-reload
sudo systemctl enable cloudflared
sudo systemctl start cloudflared

echo ""
echo "=== 安装完成 ==="
echo ""
echo "检查状态: sudo systemctl status cloudflared"
echo "查看日志: sudo journalctl -u cloudflared -f"
echo ""
echo "下一步:"
echo "1. 在 Cloudflare Dashboard 配置 Tunnel 的 Public Hostname 或 Private Network"
echo "2. 创建 VPC Service 并获取 service_id"
echo "3. 更新 wrangler.jsonc 中的 service_id"
