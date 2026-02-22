# Cloudflare Workers VPC Demo

通过 Cloudflare Workers VPC 功能连接 AWS 内网服务的完整示例。

## 架构原理

```
┌─────────────────────────────────────────────────────────────────┐
│                        Cloudflare Edge                          │
│  ┌─────────────┐      ┌─────────────┐      ┌─────────────────┐ │
│  │   Worker    │ ───▶ │ VPC Service │ ───▶ │   QUIC Tunnel   │ │
│  └─────────────┘      └─────────────┘      └────────┬────────┘ │
└────────────────────────────────────────────────────┬────────────┘
                                                     │
                                                     ▼ (出站连接)
┌────────────────────────────────────────────────────┬────────────┐
│                      AWS VPC                       │            │
│  ┌─────────────┐      ┌─────────────┐      ┌──────┴──────┐    │
│  │ 私有 API    │ ◀─── │ cloudflared │ ◀─── │ NAT Gateway │    │
│  │ (内网)      │      │   (EC2)     │      └─────────────┘    │
│  └─────────────┘      └─────────────┘                          │
│         │                                                       │
│         ▼                                                       │
│  ┌─────────────┐                                               │
│  │ S3 Endpoint │ (VPC Gateway Endpoint)                        │
│  └─────────────┘                                               │
└─────────────────────────────────────────────────────────────────┘
```

**核心要点：**
- `cloudflared` 在 VPC 内的 EC2 上运行，**主动出站**连接 Cloudflare（不需要公网 IP，不需要开入站端口）
- 流量通过 QUIC 加密隧道传输
- Worker 通过 VPC Service binding 访问内网资源

## 文件说明

| 文件 | 说明 |
|------|------|
| `src/index.ts` | Worker 代码，演示代理内网 API 和 S3 |
| `wrangler.jsonc` | Worker 配置，包含 VPC Service binding |
| `cloudformation.yaml` | AWS 基础设施一键部署模板 |
| `cloudflared-setup.sh` | 手动安装 cloudflared 的脚本 |
| `mock-api-server.py` | 内网模拟 API，用于测试连通性 |

## 快速开始

### 1. 创建 Cloudflare Tunnel

```bash
# 登录 Cloudflare Dashboard
# Zero Trust → Networks → Tunnels → Create a tunnel
# 选择 Cloudflared → 命名 → 复制 Token
```

### 2. 部署 AWS 基础设施

```bash
# 使用 CloudFormation 部署
aws cloudformation create-stack \
  --stack-name cf-workers-vpc-demo \
  --template-body file://cloudformation.yaml \
  --parameters ParameterKey=CloudflaredToken,ParameterValue=<YOUR_TOKEN> \
  --capabilities CAPABILITY_IAM

# 等待部署完成
aws cloudformation wait stack-create-complete --stack-name cf-workers-vpc-demo
```

或者手动安装 cloudflared：

```bash
# SSH 到你的 EC2 实例
chmod +x cloudflared-setup.sh
./cloudflared-setup.sh <YOUR_TOKEN>
```

### 3. 配置 Cloudflare VPC Service

1. 在 Cloudflare Dashboard 进入 **Workers & Pages** → **VPC**
2. 点击 **Create Service**
3. 选择你的 Tunnel
4. 配置目标：
   - 内网 API: `http://10.0.1.x:8080` (EC2 私有 IP)
   - S3 Endpoint: 通过 VPC Endpoint 访问
5. 复制 `service_id`

### 4. 更新 Worker 配置

编辑 `wrangler.jsonc`，替换 `<YOUR_VPC_SERVICE_ID_*>`：

```jsonc
"services": [
  {
    "binding": "PRIVATE_API",
    "service_id": "abc123...",  // 替换为实际 service_id
    "environment": "production"
  }
]
```

### 5. 部署 Worker

```bash
npm install
npx wrangler deploy
```

### 6. 测试

```bash
# 健康检查
curl https://your-worker.your-subdomain.workers.dev/health

# 访问内网 API
curl https://your-worker.your-subdomain.workers.dev/api/info

# 访问 S3 (需要配置 S3 Service)
curl https://your-worker.your-subdomain.workers.dev/s3/my-bucket/my-key
```

## 安全注意事项

1. **cloudflared 只需要出站连接** - 不需要开放任何入站端口
2. **安全组配置** - 只允许必要的出站流量 (UDP 7844 到 Cloudflare)
3. **IAM 权限** - 按最小权限原则配置 EC2 角色
4. **Tunnel Token** - 妥善保管，不要提交到代码仓库

## 常见问题

### Q: cloudflared 连不上 Cloudflare?

检查：
- 安全组是否允许 UDP 7844 出站
- NAT Gateway 是否正常工作
- Token 是否正确

```bash
# 查看 cloudflared 日志
sudo journalctl -u cloudflared -f
```

### Q: Worker 访问内网超时?

检查：
- VPC Service 配置的目标地址是否正确
- 内网服务是否在运行
- 安全组是否允许 cloudflared 访问内网服务

### Q: 如何调试?

```bash
# 在 EC2 上测试内网服务
curl http://localhost:8080/health

# 查看 cloudflared 连接状态
cloudflared tunnel info
```

## 参考链接

- [Cloudflare Workers VPC 文档](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/private-net/cloudflared/)
- [cloudflared GitHub](https://github.com/cloudflare/cloudflared)
- [AWS VPC Endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints.html)

## License

MIT
