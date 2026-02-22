#!/usr/bin/env python3
"""
Mock API Server - 用于测试 VPC 连接
在内网 EC2 上运行，模拟私有 API 服务
"""

from http.server import HTTPServer, BaseHTTPRequestHandler
import json
from datetime import datetime
import os

class MockApiHandler(BaseHTTPRequestHandler):
    """简单的 HTTP 请求处理器"""
    
    def _send_json(self, data: dict, status: int = 200):
        """发送 JSON 响应"""
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('X-Server', 'mock-api')
        self.send_header('X-Timestamp', datetime.utcnow().isoformat())
        self.end_headers()
        self.wfile.write(json.dumps(data, indent=2).encode())

    def do_GET(self):
        """处理 GET 请求"""
        path = self.path.split('?')[0]  # 移除查询参数
        
        if path == '/health':
            self._send_json({
                'status': 'healthy',
                'service': 'mock-api',
                'timestamp': datetime.utcnow().isoformat(),
                'uptime': 'running'
            })
        
        elif path == '/api/info':
            self._send_json({
                'name': 'Mock Internal API',
                'version': '1.0.0',
                'environment': 'internal',
                'hostname': os.uname().nodename
            })
        
        elif path.startswith('/api/echo'):
            self._send_json({
                'message': 'Echo from internal network',
                'path': self.path,
                'method': 'GET',
                'headers': dict(self.headers)
            })
        
        elif path == '/api/data':
            # 模拟返回一些数据
            self._send_json({
                'items': [
                    {'id': 1, 'name': 'Item 1', 'value': 100},
                    {'id': 2, 'name': 'Item 2', 'value': 200},
                    {'id': 3, 'name': 'Item 3', 'value': 300}
                ],
                'total': 3,
                'source': 'internal-database'
            })
        
        else:
            self._send_json({
                'message': 'Hello from internal API',
                'path': path,
                'available_endpoints': [
                    '/health',
                    '/api/info',
                    '/api/echo',
                    '/api/data'
                ]
            })

    def do_POST(self):
        """处理 POST 请求"""
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else b''
        
        try:
            data = json.loads(body) if body else {}
        except json.JSONDecodeError:
            data = {'raw': body.decode('utf-8', errors='ignore')}
        
        self._send_json({
            'message': 'POST received',
            'path': self.path,
            'body': data,
            'timestamp': datetime.utcnow().isoformat()
        })

    def log_message(self, format, *args):
        """自定义日志格式"""
        print(f"[{datetime.utcnow().isoformat()}] {args[0]}")


def run_server(host: str = '0.0.0.0', port: int = 8080):
    """启动服务器"""
    server_address = (host, port)
    httpd = HTTPServer(server_address, MockApiHandler)
    
    print(f"=== Mock API Server ===")
    print(f"Listening on {host}:{port}")
    print(f"Endpoints:")
    print(f"  GET  /health     - 健康检查")
    print(f"  GET  /api/info   - 服务信息")
    print(f"  GET  /api/echo   - Echo 测试")
    print(f"  GET  /api/data   - 模拟数据")
    print(f"  POST /*          - Echo POST body")
    print(f"")
    print(f"Press Ctrl+C to stop")
    print(f"")
    
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
        httpd.shutdown()


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='Mock API Server')
    parser.add_argument('--host', default='0.0.0.0', help='Bind host')
    parser.add_argument('--port', type=int, default=8080, help='Bind port')
    args = parser.parse_args()
    
    run_server(args.host, args.port)
