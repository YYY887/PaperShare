"""
邮件发送工具
"""
import aiosmtplib
import ssl
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.utils import formataddr
from typing import Optional, Tuple
import random
import string
from html import escape
from datetime import datetime, timedelta
from app.core.config import settings

# 验证码存储（生产环境建议使用 Redis）
verification_codes = {}  # {email: {"code": "123456", "expires": datetime}}


def _build_smtp_tls_context() -> ssl.SSLContext:
    """构建兼容 OpenSSL 3.0 的 TLS 上下文，忽略部分邮件服务器关闭连接时未发送 close_notify 导致的 Unexpected EOF。"""
    ctx = ssl.create_default_context()
    ctx.options |= getattr(ssl, "OP_IGNORE_UNEXPECTED_EOF", 0)
    return ctx


async def _smtp_send(message: MIMEMultipart, smtp_user: str, smtp_password: str) -> None:
    port = int(settings.SMTP_PORT or 587)
    await aiosmtplib.send(
        message,
        hostname=settings.SMTP_HOST,
        port=port,
        username=smtp_user,
        password=smtp_password,
        use_tls=(port == 465),
        start_tls=(port == 587),
        tls_context=_build_smtp_tls_context(),
        timeout=15,
    )


async def send_email(
    to_email: str,
    subject: str,
    html_content: str,
    from_name: Optional[str] = None
) -> bool:
    """
    发送HTML邮件
    
    Args:
        to_email: 收件人邮箱
        subject: 邮件主题
        html_content: HTML格式的邮件内容
        from_name: 发件人名称，默认使用配置中的名称
    
    Returns:
        bool: 发送是否成功
    """
    try:
        # 创建邮件对象
        message = MIMEMultipart("alternative")
        message["Subject"] = subject
        message["From"] = formataddr((from_name or settings.SMTP_FROM_NAME, settings.SMTP_FROM_EMAIL))
        message["To"] = to_email
        
        # 添加HTML内容
        html_part = MIMEText(html_content, "html", "utf-8")
        message.attach(html_part)
        
        # 发送邮件
        await _smtp_send(message, settings.SMTP_USER, settings.SMTP_PASSWORD)
        
        return True
    except Exception as e:
        print(f"邮件发送失败: {e}")
        return False


def generate_rejection_email_html(filename: str, reject_reason: str) -> str:
    """
    生成审核拒绝邮件的HTML内容（黑白样式）
    
    Args:
        filename: 被拒绝的文件名
        reject_reason: 拒绝原因
    
    Returns:
        str: HTML格式的邮件内容
    """
    html = f"""
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>文件审核通知</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Microsoft YaHei', Arial, sans-serif; background-color: #f5f5f5;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 20px;">
        <tr>
            <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <!-- 头部 -->
                    <tr>
                        <td style="background-color: #2c2c2c; padding: 30px 40px; text-align: center;">
                            <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600;">千秋盒</h1>
                            <p style="margin: 10px 0 0 0; color: #cccccc; font-size: 14px;">文件审核通知</p>
                        </td>
                    </tr>
                    
                    <!-- 内容区域 -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="margin: 0 0 20px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                您好，
                            </p>
                            
                            <p style="margin: 0 0 30px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                很遗憾地通知您，您上传的文件未能通过审核。
                            </p>
                            
                            <!-- 文件信息卡片 -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9f9f9; border: 1px solid #e0e0e0; border-radius: 6px; margin-bottom: 30px;">
                                <tr>
                                    <td style="padding: 20px;">
                                        <table width="100%" cellpadding="0" cellspacing="0">
                                            <tr>
                                                <td style="padding: 8px 0; color: #666666; font-size: 14px; width: 80px;">
                                                    <strong>文件名称：</strong>
                                                </td>
                                                <td style="padding: 8px 0; color: #333333; font-size: 14px;">
                                                    {filename}
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style="padding: 8px 0; color: #666666; font-size: 14px; vertical-align: top;">
                                                    <strong>拒绝原因：</strong>
                                                </td>
                                                <td style="padding: 8px 0; color: #d32f2f; font-size: 14px; line-height: 1.6;">
                                                    {reject_reason}
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                            
                            <p style="margin: 0 0 20px 0; color: #666666; font-size: 14px; line-height: 1.6;">
                                请您根据拒绝原因修改后重新上传，感谢您的理解与配合。
                            </p>
                            
                            <p style="margin: 0; color: #666666; font-size: 14px; line-height: 1.6;">
                                如有疑问，请联系我们的客服团队。
                            </p>
                        </td>
                    </tr>
                    
                    <!-- 分割线 -->
                    <tr>
                        <td style="padding: 0 40px;">
                            <div style="border-top: 1px solid #e0e0e0;"></div>
                        </td>
                    </tr>
                    
                    <!-- 页脚 -->
                    <tr>
                        <td style="padding: 30px 40px; text-align: center;">
                            <p style="margin: 0 0 10px 0; color: #999999; font-size: 12px;">
                                此邮件由系统自动发送，请勿直接回复
                            </p>
                            <p style="margin: 0; color: #999999; font-size: 12px;">
                                © 2026 千秋盒 版权所有
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
    """
    return html.strip()


def generate_upload_success_email_html(username: str, filename: str) -> str:
    """
    生成上传成功感谢邮件的HTML内容。

    Args:
        username: 上传用户昵称
        filename: 上传的文件名

    Returns:
        str: HTML格式的邮件内容
    """
    safe_username = escape(username or "同学")
    safe_filename = escape(filename)
    html = f"""
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>资料上传成功</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Microsoft YaHei', Arial, sans-serif; background-color: #f5f5f5;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 20px;">
        <tr>
            <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <tr>
                        <td style="background-color: #2c2c2c; padding: 30px 40px; text-align: center;">
                            <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600;">千秋盒</h1>
                            <p style="margin: 10px 0 0 0; color: #cccccc; font-size: 14px;">资料上传成功</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 40px;">
                            <p style="margin: 0 0 20px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                {safe_username}，您好：
                            </p>
                            <p style="margin: 0 0 24px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                您的资料已成功上传，系统已提交审核。感谢您愿意分享学习资料，您的贡献将帮助更多同学共同进步。
                            </p>
                            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9f9f9; border: 1px solid #e0e0e0; border-radius: 6px; margin-bottom: 24px;">
                                <tr>
                                    <td style="padding: 20px; color: #333333; font-size: 14px; line-height: 1.6;">
                                        <strong>资料名称：</strong>{safe_filename}<br>
                                        <strong>当前状态：</strong>等待审核
                                    </td>
                                </tr>
                            </table>
                            <p style="margin: 0; color: #666666; font-size: 14px; line-height: 1.6;">
                                审核通过后资料会展示在平台中。如资料未通过审核，我们也会通过站内状态或邮件提醒您原因。
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 0 40px;"><div style="border-top: 1px solid #e0e0e0;"></div></td>
                    </tr>
                    <tr>
                        <td style="padding: 30px 40px; text-align: center;">
                            <p style="margin: 0 0 10px 0; color: #999999; font-size: 12px;">此邮件由系统自动发送，请勿直接回复</p>
                            <p style="margin: 0; color: #999999; font-size: 12px;">© 2026 千秋盒 版权所有</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
    """
    return html.strip()


def generate_approval_email_html(username: str, filename: str, reward_points: int = 0) -> str:
    """
    生成资料审核通过邮件的HTML内容。

    Args:
        username: 上传用户昵称
        filename: 通过审核的文件名
        reward_points: 审核通过获得的积分

    Returns:
        str: HTML格式的邮件内容
    """
    safe_username = escape(username or "同学")
    safe_filename = escape(filename)
    reward_text = f"，并已获得 {reward_points} 积分奖励" if reward_points else ""
    html = f"""
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>资料审核通过</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Microsoft YaHei', Arial, sans-serif; background-color: #f5f5f5;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 20px;">
        <tr>
            <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <tr>
                        <td style="background-color: #1f2937; padding: 30px 40px; text-align: center;">
                            <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600;">千秋盒</h1>
                            <p style="margin: 10px 0 0 0; color: #d1d5db; font-size: 14px;">资料审核通过</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 40px;">
                            <p style="margin: 0 0 20px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                {safe_username}，您好：
                            </p>
                            <p style="margin: 0 0 24px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                恭喜！您上传的资料已通过审核，现在可以在平台中被同学们发现和下载{reward_text}。
                            </p>
                            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; margin-bottom: 24px;">
                                <tr>
                                    <td style="padding: 20px; color: #333333; font-size: 14px; line-height: 1.8;">
                                        <strong>资料名称：</strong>{safe_filename}<br>
                                        <strong>当前状态：</strong><span style="color: #059669; font-weight: 600;">审核通过</span>
                                    </td>
                                </tr>
                            </table>
                            <p style="margin: 0; color: #666666; font-size: 14px; line-height: 1.6;">
                                感谢您为资料共享社区贡献优质内容，期待您继续分享更多学习资料。
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 0 40px;"><div style="border-top: 1px solid #e0e0e0;"></div></td>
                    </tr>
                    <tr>
                        <td style="padding: 30px 40px; text-align: center;">
                            <p style="margin: 0 0 10px 0; color: #999999; font-size: 12px;">此邮件由系统自动发送，请勿直接回复</p>
                            <p style="margin: 0; color: #999999; font-size: 12px;">© 2026 千秋盒 版权所有</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
    """
    return html.strip()


def generate_verification_code(length: int = 6) -> str:
    """
    生成随机验证码
    
    Args:
        length: 验证码长度，默认6位
    
    Returns:
        str: 验证码
    """
    return ''.join(random.choices(string.digits, k=length))


async def send_verification_code(
    to_email: str,
    smtp_user: str,
    smtp_password: str,
    expires_minutes: int = 10
) -> Tuple[bool, str]:
    """
    发送邮箱验证码
    
    Args:
        to_email: 收件人邮箱
        smtp_user: SMTP用户名（发件邮箱）
        smtp_password: SMTP密码或授权码
        expires_minutes: 验证码有效期（分钟），默认10分钟
    
    Returns:
        Tuple[bool, str]: (是否成功, 消息)
    """
    try:
        # 生成验证码
        code = generate_verification_code()
        
        # 存储验证码和过期时间
        verification_codes[to_email] = {
            "code": code,
            "expires": datetime.utcnow() + timedelta(minutes=expires_minutes)
        }
        
        # 生成邮件HTML内容
        html_content = generate_verification_code_email_html(code, expires_minutes)
        
        # 创建邮件对象
        message = MIMEMultipart("alternative")
        message["Subject"] = "千秋盒 - 邮箱验证码"
        message["From"] = formataddr((settings.SMTP_FROM_NAME, smtp_user))
        message["To"] = to_email
        
        # 添加HTML内容
        html_part = MIMEText(html_content, "html", "utf-8")
        message.attach(html_part)
        
        # 发送邮件
        await _smtp_send(message, smtp_user, smtp_password)
        
        return True, "验证码已发送"
    except Exception as e:
        print(f"发送验证码失败: {e}")
        return False, f"发送失败: {str(e)}"


def verify_code(email: str, code: str) -> Tuple[bool, str]:
    """
    验证邮箱验证码
    
    Args:
        email: 邮箱地址
        code: 验证码
    
    Returns:
        Tuple[bool, str]: (是否验证成功, 消息)
    """
    if email not in verification_codes:
        return False, "验证码不存在或已过期"
    
    stored_data = verification_codes[email]
    
    # 检查是否过期
    if datetime.utcnow() > stored_data["expires"]:
        del verification_codes[email]
        return False, "验证码已过期"
    
    # 验证码是否正确
    if stored_data["code"] != code:
        return False, "验证码错误"
    
    # 验证成功，删除验证码
    del verification_codes[email]
    return True, "验证成功"


def generate_verification_code_email_html(code: str, expires_minutes: int) -> str:
    """
    生成验证码邮件的HTML内容（黑白样式）
    
    Args:
        code: 验证码
        expires_minutes: 有效期（分钟）
    
    Returns:
        str: HTML格式的邮件内容
    """
    html = f"""
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>邮箱验证码</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Microsoft YaHei', Arial, sans-serif; background-color: #f5f5f5;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 20px;">
        <tr>
            <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <!-- 头部 -->
                    <tr>
                        <td style="background-color: #2c2c2c; padding: 30px 40px; text-align: center;">
                            <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 600;">千秋盒</h1>
                            <p style="margin: 10px 0 0 0; color: #cccccc; font-size: 14px;">邮箱验证码</p>
                        </td>
                    </tr>
                    
                    <!-- 内容区域 -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="margin: 0 0 20px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                您好，
                            </p>
                            
                            <p style="margin: 0 0 30px 0; color: #333333; font-size: 16px; line-height: 1.6;">
                                您正在进行邮箱验证，您的验证码是：
                            </p>
                            
                            <!-- 验证码卡片 -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 30px;">
                                <tr>
                                    <td align="center" style="padding: 30px; background-color: #f9f9f9; border: 2px dashed #cccccc; border-radius: 6px;">
                                        <div style="font-size: 36px; font-weight: bold; color: #2c2c2c; letter-spacing: 8px; font-family: 'Courier New', monospace;">
                                            {code}
                                        </div>
                                    </td>
                                </tr>
                            </table>
                            
                            <p style="margin: 0 0 15px 0; color: #666666; font-size: 14px; line-height: 1.6;">
                                验证码有效期为 <strong>{expires_minutes} 分钟</strong>，请尽快完成验证。
                            </p>
                            
                            <p style="margin: 0 0 20px 0; color: #666666; font-size: 14px; line-height: 1.6;">
                                如果这不是您本人的操作，请忽略此邮件。
                            </p>
                            
                            <div style="margin-top: 30px; padding: 15px; background-color: #fff9e6; border-left: 4px solid #ffc107; border-radius: 4px;">
                                <p style="margin: 0; color: #856404; font-size: 13px; line-height: 1.6;">
                                    <strong>安全提示：</strong>请勿将验证码告知他人，千秋盒工作人员不会向您索要验证码。
                                </p>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- 分割线 -->
                    <tr>
                        <td style="padding: 0 40px;">
                            <div style="border-top: 1px solid #e0e0e0;"></div>
                        </td>
                    </tr>
                    
                    <!-- 页脚 -->
                    <tr>
                        <td style="padding: 30px 40px; text-align: center;">
                            <p style="margin: 0 0 10px 0; color: #999999; font-size: 12px;">
                                此邮件由系统自动发送，请勿直接回复
                            </p>
                            <p style="margin: 0; color: #999999; font-size: 12px;">
                                © 2026 千秋盒 版权所有
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
    """
    return html.strip()
