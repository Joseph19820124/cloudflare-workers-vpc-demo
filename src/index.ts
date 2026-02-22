/**
 * Cloudflare Workers VPC Demo
 * 演示如何通过 VPC Service 连接 AWS 内网服务
 */

interface Env {
  // VPC Service bindings
  PRIVATE_API: Fetcher;      // 内网 API 服务
  S3_ENDPOINT: Fetcher;      // S3 VPC Endpoint
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 路由处理
      if (path === '/health') {
        return healthCheck(env);
      }

      if (path.startsWith('/api/')) {
        return proxyPrivateApi(request, env, path);
      }

      if (path.startsWith('/s3/')) {
        return proxyS3(request, env, path);
      }

      return new Response(JSON.stringify({
        message: 'Cloudflare Workers VPC Demo',
        endpoints: {
          '/health': '健康检查',
          '/api/*': '代理内网 API',
          '/s3/*': '代理 S3 私有存储桶'
        }
      }), {
        headers: { 'Content-Type': 'application/json' }
      });

    } catch (error) {
      return new Response(JSON.stringify({
        error: error instanceof Error ? error.message : 'Unknown error'
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }
};

// 健康检查 - 测试 VPC 连接
async function healthCheck(env: Env): Promise<Response> {
  const results: Record<string, any> = {
    timestamp: new Date().toISOString(),
    checks: {}
  };

  // 检查内网 API
  try {
    const apiResp = await env.PRIVATE_API.fetch('http://internal-api/health');
    results.checks.privateApi = {
      status: apiResp.ok ? 'healthy' : 'unhealthy',
      statusCode: apiResp.status
    };
  } catch (e) {
    results.checks.privateApi = {
      status: 'error',
      message: e instanceof Error ? e.message : 'Unknown'
    };
  }

  // 检查 S3 Endpoint
  try {
    const s3Resp = await env.S3_ENDPOINT.fetch('http://s3-endpoint/');
    results.checks.s3Endpoint = {
      status: s3Resp.status < 500 ? 'healthy' : 'unhealthy',
      statusCode: s3Resp.status
    };
  } catch (e) {
    results.checks.s3Endpoint = {
      status: 'error',
      message: e instanceof Error ? e.message : 'Unknown'
    };
  }

  const allHealthy = Object.values(results.checks).every(
    (c: any) => c.status === 'healthy'
  );

  return new Response(JSON.stringify(results, null, 2), {
    status: allHealthy ? 200 : 503,
    headers: { 'Content-Type': 'application/json' }
  });
}

// 代理内网 API
async function proxyPrivateApi(
  request: Request,
  env: Env,
  path: string
): Promise<Response> {
  const internalPath = path.replace('/api', '');
  const internalUrl = `http://internal-api${internalPath}`;

  const resp = await env.PRIVATE_API.fetch(internalUrl, {
    method: request.method,
    headers: request.headers,
    body: request.method !== 'GET' ? request.body : undefined
  });

  return new Response(resp.body, {
    status: resp.status,
    headers: resp.headers
  });
}

// 代理 S3 私有存储桶
async function proxyS3(
  request: Request,
  env: Env,
  path: string
): Promise<Response> {
  // path: /s3/bucket-name/key
  const s3Path = path.replace('/s3/', '');
  const [bucket, ...keyParts] = s3Path.split('/');
  const key = keyParts.join('/');

  if (!bucket) {
    return new Response(JSON.stringify({ error: 'Bucket name required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // 通过 VPC Endpoint 访问 S3
  const s3Url = `http://s3-endpoint/${bucket}/${key}`;
  
  const resp = await env.S3_ENDPOINT.fetch(s3Url, {
    method: request.method,
    headers: {
      ...Object.fromEntries(request.headers),
      'Host': `${bucket}.s3.amazonaws.com`
    }
  });

  return new Response(resp.body, {
    status: resp.status,
    headers: resp.headers
  });
}
