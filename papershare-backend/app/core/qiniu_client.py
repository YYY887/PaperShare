from qiniu import Auth, put_data, BucketManager, Region, set_default
from .config import settings, BASE_DIR
from pathlib import Path
from urllib.parse import quote
import uuid


class _ResilientRegion(Region):
    """在 uc.qbox.me 节点查询失败或返回 null 时，自动回退到已有缓存（即使过期）或默认华南 z2 节点，避免 qiniu SDK 报 NoneType 错误。"""

    def get_bucket_hosts(self, ak, bucket, home_dir, force=False):
        try:
            return super().get_bucket_hosts(ak, bucket, home_dir, force=force)
        except Exception:
            key = f"{self.scheme}:{ak}:{bucket}"
            if not self.host_cache and home_dir is not None:
                self.host_cache_from_file(home_dir)
            if key in self.host_cache and self.host_cache[key].get("upHosts"):
                return self.host_cache[key]
            # 兜底华南 z2 上传节点
            return {
                "upHosts": ["http://upload-z2.qiniup.com", "http://up-z2.qiniup.com"],
                "ioHosts": ["http://iovip-z2.qbox.me"],
                "rsHosts": ["http://rs-z2.qbox.me"],
                "rsfHosts": ["http://rsf-z2.qbox.me"],
                "apiHosts": ["http://api-z2.qiniu.com"],
            }


class QiniuClient:
    """统一存储客户端：支持七牛云 (qiniu) 与本地磁盘 (local) 两种存储策略。"""

    def __init__(self):
        self.storage_type = (settings.STORAGE_TYPE or "qiniu").strip().lower()
        self.auth = None
        self.bucket = None
        self.domain = None
        self.local_dir = None

        if self.storage_type == "local":
            raw_dir = Path(settings.LOCAL_STORAGE_DIR or "static/uploads")
            self.local_dir = raw_dir if raw_dir.is_absolute() else (BASE_DIR / raw_dir)
            self.local_dir = self.local_dir.resolve()
            self.local_dir.mkdir(parents=True, exist_ok=True)
            print(f"✓ 本地存储客户端初始化成功: dir={self.local_dir}")
            return

        # 检查七牛云配置是否存在
        if not settings.QINIU_ACCESS_KEY or not settings.QINIU_SECRET_KEY:
            print("警告: 七牛云配置未设置，文件上传功能将不可用")
            return

        access_key = str(settings.QINIU_ACCESS_KEY).strip()
        secret_key = str(settings.QINIU_SECRET_KEY).strip()

        if len(access_key) < 10 or len(secret_key) < 10:
            print("警告: 七牛云密钥格式可能不正确")
            print(f"  Access Key 长度: {len(access_key)}")
            print(f"  Secret Key 长度: {len(secret_key)}")
            return

        try:
            set_default(default_zone=_ResilientRegion(home_dir=str(BASE_DIR)))
            self.auth = Auth(access_key, secret_key)
            self.bucket = settings.QINIU_BUCKET_NAME
            self.domain = self._resolve_domain()
            if self.domain:
                print(f"✓ 七牛云客户端初始化成功: bucket={self.bucket}, domain={self.domain}")
            else:
                print(f"警告: 七牛云客户端已初始化 (bucket={self.bucket})，但未能获取到绑定域名")
        except ValueError as e:
            print(f"✗ 错误: 七牛云密钥无效 - {e}")
            self.auth = None
            self.bucket = None
            self.domain = None
        except Exception as e:
            print(f"✗ 错误: 七牛云客户端初始化失败 - {e}")
            self.auth = None
            self.bucket = None
            self.domain = None

    @property
    def is_local(self) -> bool:
        return self.storage_type == "local"

    def _safe_key(self, filename: str) -> str:
        clean_name = Path((filename or "").replace("\\", "/")).name.strip()
        if not clean_name or clean_name in (".", ".."):
            return uuid.uuid4().hex
        return clean_name

    def _safe_relative_key(self, key: str) -> str:
        parts = [p for p in (key or "").replace("\\", "/").split("/") if p and p not in (".", "..")]
        return "/".join(parts)

    def _resolve_local_path(self, key: str) -> Path:
        if not self.local_dir:
            raise Exception("本地存储未初始化")
        rel = self._safe_relative_key(key)
        if not rel:
            raise ValueError("非法文件路径")
        target = (self.local_dir / rel).resolve()
        if not target.is_relative_to(self.local_dir):
            raise ValueError("非法文件路径")
        return target

    def _build_local_url(self, key: str, attname: str | None = None) -> str:
        base = (getattr(settings, "PUBLIC_BASE_URL", "") or "").strip().rstrip("/")
        encoded_key = quote(key, safe="/")
        if attname:
            path = f"/api/files/local-download/{quote(key, safe='')}?attname={quote(attname)}"
        else:
            path = f"/uploads/{encoded_key}"
        return f"{base}{path}" if base else path

    def read_local_file(self, key: str) -> bytes | None:
        """本地存储模式下直接读取文件字节。"""
        if not self.is_local:
            return None
        try:
            target = self._resolve_local_path(key)
            if target.exists() and target.is_file():
                return target.read_bytes()
        except Exception:
            return None
        return None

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
        """获取上传凭证（仅七牛云模式）。"""
        if not self.auth:
            raise Exception("七牛云未正确配置")
        return self.auth.upload_token(self.bucket, key, expires)

    def upload_file(self, file_data: bytes, filename: str) -> dict:
        """上传文件（按 STORAGE_TYPE 自动路由到本地磁盘或七牛云，均使用原文件名）。"""
        key = self._safe_key(filename)
        return self.upload_key(key, file_data, original_name=filename)

    def upload_key(self, key: str, file_data: bytes, original_name: str | None = None) -> dict:
        """按指定存储 Key（可包含目录前缀，如 缓存图/cover-1.png）上传文件。"""
        clean_key = self._safe_relative_key(key) or uuid.uuid4().hex
        orig = original_name or Path(clean_key).name

        if self.is_local:
            try:
                target = self._resolve_local_path(clean_key)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(file_data)
                return {
                    "success": True,
                    "key": clean_key,
                    "url": self._build_local_url(clean_key),
                    "original_name": orig,
                }
            except Exception as e:
                return {"success": False, "error": f"本地文件保存失败: {e}"}

        if not self.auth:
            return {"success": False, "error": "七牛云未正确配置"}

        try:
            token = self.get_upload_token(clean_key)
            ret, info = put_data(token, clean_key, file_data)
        except Exception as e:
            return {"success": False, "error": f"七牛云上传异常（可检查网络/AK配置或改用 STORAGE_TYPE=local）: {e}"}

        if info.status_code == 200:
            domain = self._ensure_domain()
            encoded_key = quote(clean_key, safe="/")
            return {
                "success": True,
                "key": clean_key,
                "url": f"{domain}/{encoded_key}",
                "original_name": orig,
            }
        return {"success": False, "error": str(info)}

    async def download_key(self, key: str) -> bytes | None:
        """从当前存储（本地或七牛云）拉取指定 Key 的字节内容，不存在时返回 None。"""
        if self.is_local:
            return self.read_local_file(key)
        if not self.auth:
            return None
        try:
            import httpx
            url = self.get_file_url(key)
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.get(url)
                if resp.status_code == 200:
                    return resp.content
        except Exception:
            return None
        return None

    def delete_file(self, key: str) -> bool:
        """删除文件。"""
        if self.is_local:
            try:
                target = self._resolve_local_path(key)
                if target.exists() and target.is_file():
                    target.unlink()
                return True
            except Exception:
                return False

        if not self.auth:
            return False
        bucket_manager = BucketManager(self.auth)
        ret, info = bucket_manager.delete(self.bucket, key)
        return info.status_code == 200

    def get_file_url(
        self, key: str, expires: int = 300, attname: str | None = None
    ) -> str:
        """获取文件访问/下载链接。"""
        if self.is_local:
            return self._build_local_url(key, attname=attname)

        if not self.auth:
            raise Exception("七牛云未正确配置")
        domain = self._ensure_domain()
        encoded_key = quote(key, safe="/")
        base_url = f"{domain}/{encoded_key}"
        if attname:
            base_url = f"{base_url}?attname={quote(attname)}"

        return self.auth.private_download_url(base_url, expires)


qiniu_client = QiniuClient()
