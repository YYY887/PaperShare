from qiniu import Auth, put_data, BucketManager
from .config import settings
from pathlib import Path
from urllib.parse import quote
import uuid

class QiniuClient:
    def __init__(self):
        # 检查配置是否存在
        if not settings.QINIU_ACCESS_KEY or not settings.QINIU_SECRET_KEY:
            print("警告: 七牛云配置未设置，文件上传功能将不可用")
            self.auth = None
            self.bucket = None
            self.domain = None
            return
        
        # 去除可能的空格和换行符
        access_key = str(settings.QINIU_ACCESS_KEY).strip()
        secret_key = str(settings.QINIU_SECRET_KEY).strip()
        
        # 验证 key 格式
        if len(access_key) < 10 or len(secret_key) < 10:
            print(f"警告: 七牛云密钥格式可能不正确")
            print(f"  Access Key 长度: {len(access_key)}")
            print(f"  Secret Key 长度: {len(secret_key)}")
            self.auth = None
            self.bucket = None
            self.domain = None
            return
        
        try:
            self.auth = Auth(access_key, secret_key)
            self.bucket = settings.QINIU_BUCKET_NAME
            self.domain = self._resolve_domain()
            if self.domain:
                print(f"✓ 七牛云客户端初始化成功: bucket={self.bucket}, domain={self.domain}")
            else:
                print(f"警告: 七牛云客户端已初始化 (bucket={self.bucket})，但未能获取到绑定域名")
        except ValueError as e:
            print(f"✗ 错误: 七牛云密钥无效 - {e}")
            print(f"  请检查 .env 文件中的 QINIU_ACCESS_KEY 和 QINIU_SECRET_KEY")
            print(f"  Access Key: {access_key[:10]}...")
            self.auth = None
            self.bucket = None
            self.domain = None
        except Exception as e:
            print(f"✗ 错误: 七牛云客户端初始化失败 - {e}")
            self.auth = None
            self.bucket = None
            self.domain = None
    
    def _normalize_domain(self, domain: str) -> str:
        domain = (domain or "").strip().rstrip("/")
        if not domain:
            return ""
        if not domain.startswith(("http://", "https://")):
            domain = f"https://{domain}"
        return domain

    def _resolve_domain(self) -> str:
        """优先使用显式配置的 QINIU_DOMAIN，未配置时通过七牛云 API 自动获取空间绑定域名。"""
        configured = self._normalize_domain(getattr(settings, "QINIU_DOMAIN", ""))
        if configured:
            return configured
        if not self.auth or not self.bucket:
            return ""
        try:
            bucket_manager = BucketManager(self.auth)
            domains, info = bucket_manager.list_domains(self.bucket)
            if info.status_code == 200 and isinstance(domains, list) and domains:
                # 优先选择非七牛测试域名，其次取第一个
                custom_domains = [d for d in domains if not d.endswith((".bkt.clouddn.com", ".qiniudn.com", ".clouddn.com"))]
                chosen = custom_domains[0] if custom_domains else domains[0]
                return self._normalize_domain(chosen)
        except Exception as e:
            print(f"警告: 自动获取七牛云空间域名失败: {e}")
        return ""

    def _ensure_domain(self) -> str:
        if not self.domain:
            self.domain = self._resolve_domain()
        if not self.domain:
            raise Exception("未能获取七牛云访问域名，请检查存储空间是否已绑定域名")
        return self.domain

    def get_upload_token(self, key: str = None, expires: int = 3600) -> str:
        """获取上传凭证"""
        if not self.auth:
            raise Exception("七牛云未正确配置")
        return self.auth.upload_token(self.bucket, key, expires)
    
    def upload_file(self, file_data: bytes, filename: str) -> dict:
        """上传文件到七牛云"""
        if not self.auth:
            return {"success": False, "error": "七牛云未正确配置"}
        
        # 使用原文件名作为七牛云存储 key（去除路径前缀，空文件名时回退到 UUID）
        clean_name = Path((filename or "").replace("\\", "/")).name.strip()
        key = clean_name if clean_name else uuid.uuid4().hex
        
        token = self.get_upload_token(key)
        ret, info = put_data(token, key, file_data)
        
        if info.status_code == 200:
            domain = self._ensure_domain()
            encoded_key = quote(key, safe="/")
            return {
                "success": True,
                "key": key,
                "url": f"{domain}/{encoded_key}",
                "original_name": filename
            }
        return {"success": False, "error": str(info)}
    
    def delete_file(self, key: str) -> bool:
        """删除文件"""
        if not self.auth:
            return False
        bucket_manager = BucketManager(self.auth)
        ret, info = bucket_manager.delete(self.bucket, key)
        return info.status_code == 200
    
    def get_file_url(
        self, key: str, expires: int = 300, attname: str | None = None
    ) -> str:
        """获取私有文件下载链接（默认 5 分钟过期）。

        attname: 可选，用于自定义下载文件名（七牛 fop attname 参数）。
        """
        if not self.auth:
            raise Exception("七牛云未正确配置")
        domain = self._ensure_domain()
        encoded_key = quote(key, safe="/")
        base_url = f"{domain}/{encoded_key}"
        if attname:
            # attname 需要 URL-safe，七牛官方推荐 base64-urlsafe；这里用 percent-encode 兼容性更好
            base_url = f"{base_url}?attname={quote(attname)}"

        return self.auth.private_download_url(base_url, expires)

qiniu_client = QiniuClient()
