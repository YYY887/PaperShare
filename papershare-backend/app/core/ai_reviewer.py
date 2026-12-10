"""
AI 自动审核模块 - 使用硅基流动 API
真正读取文件内容进行审核，并重点提取年份与试卷资料名称
"""
import httpx
import io
import json
import re
import ast
from typing import Tuple, Optional
from pydantic import BaseModel, Field, StrictBool, ValidationError
from .config import settings

class AIReviewResult(BaseModel):
    """AI审核结果结构，严格限制模型必须返回的字段类型。"""
    approved: StrictBool = Field(description="是否通过审核，必须是 JSON 布尔值 true 或 false")
    reason: str = Field(min_length=1, max_length=300, description="审核原因")
    summary: str = Field(default="", max_length=40, description="资料摘要")


def _normalize_review_result_keys(data: dict) -> dict:
    """兼容模型把字段名翻译/缩写，但仍保持 approved 类型严格校验。"""
    aliases = {
        "approved": "approved",
        "approve": "approved",
        "is_approved": "approved",
        "passed": "approved",
        "允许": "approved",
        "通过": "approved",
        "是否通过": "approved",
        "审核通过": "approved",
        "reason": "reason",
        "原因": "reason",
        "审核原因": "reason",
        "拒绝原因": "reason",
        "summary": "summary",
        "s": "summary",
        "摘要": "summary",
        "资料摘要": "summary",
        "概括": "summary",
    }
    normalized = {}
    for key, value in data.items():
        normalized_key = aliases.get(str(key).strip())
        if normalized_key and normalized_key not in normalized:
            normalized[normalized_key] = value

    # 有些模型会返回 {"approved": true, "s": "..."}，甚至重复 s 字段导致原因丢失。
    # 只要 approved 仍是严格布尔值，就用确定性默认文案补齐缺失字段，不再根据关键词猜测通过/拒绝。
    if isinstance(normalized.get("approved"), bool):
        if not normalized.get("reason"):
            normalized["reason"] = (
                "AI判断该资料符合学习资料共享要求"
                if normalized["approved"]
                else "AI判断该资料不符合学习资料共享要求"
            )
        if not normalized.get("summary"):
            normalized["summary"] = "学习资料" if normalized["approved"] else "未通过资料"
    return normalized

# 基础审核提示词（无法读取内容时使用，基于元数据）
BASIC_REVIEW_PROMPT = """你是学习资料共享平台的资料审核助手。请根据元信息判断资料是否适合公开分享，并稳定输出 JSON。

请根据以下元信息判断该资料是否应该通过审核：
- 文件名：{filename}
- 文件描述：{description}
- 文件分类：{category}
- 文件类型：{file_type}
- 文件大小：{file_size}

【审核目标】：
1. 明确属于公共学习资料、课程资料、试卷、题库、教材、课件、教程、复习资料的，应通过。
2. 只有发现明确个人隐私、个人作业/报告、简历申请表、违法违规、广告营销、与学习明显无关时，才拒绝。
3. 如果资料名称比较笼统（如“提交部分.doc”“复习资料.doc”），但分类/描述显示为课程学习资料，且没有明确违规信息，应通过。
4. 如果无法读取内容或内容乱码，请优先根据文件名、分类、描述判断，不要因为缺少年份或内容不完整而拒绝。

【必须直接拒绝的内容（approved=false）】：
1. 明确包含已填写的个人信息：真实姓名+学号、手机号、身份证号、邮箱、具体班级等。
2. 明确属于个人作业、个人实验报告、个人课设/毕设、个人总结、个人申请表、个人简历。
3. 违法、色情、暴力、政治敏感、广告营销内容。
4. 与学习完全无关的内容。

【允许通过的内容（approved=true）】：
1. 公共教材、课件、PPT、笔记整理、复习资料、学习提纲。
2. 公开试卷、题库、习题集、答案解析、课程练习资料。
3. 通用技术教程、编程资料、公开学术资料。
4. 空白模板或未填写个人信息的通用表格。

【输出要求，必须严格遵守】：
1. 只输出一个 JSON 对象，不要 Markdown，不要代码块，不要解释文字。
2. JSON 必须且只能包含 approved、reason、summary 三个字段，字段名必须使用英文，不能翻译成中文。
3. approved 必须是 JSON 布尔值 true 或 false，不能是字符串，不能输出 truetrue、falsefalse、True、False。
4. reason 简明说明通过或拒绝原因。
5. summary 用 10-30 个字概括资料；有年份就写年份，没有年份也可以不写，不能编造年份。

唯一允许的输出格式：
{{"approved": true, "reason": "这是课程学习资料，未发现个人隐私或违规内容", "summary": "大学英语课程资料"}}
"""

# 内容审核提示词（读取到内容时使用）
CONTENT_REVIEW_PROMPT = """你是学习资料共享平台的资料审核助手。请阅读文件内容，判断资料是否适合公开分享，并稳定输出 JSON。

文件基本信息：
- 文件名：{filename}
- 文件描述：{description}

文件内容（可能是文本提取结果，可能不完整或有少量乱码，截取前5000字）：
---
{content}
---

【审核目标】：
1. 明确属于公共学习资料、课程资料、试卷、题库、教材、课件、教程、复习资料的，应通过。
2. 只有发现明确个人隐私、个人作业/报告、简历申请表、违法违规、广告营销、与学习明显无关时，才拒绝。
3. 如果内容提取不完整、夹杂乱码，但仍能判断是课程学习资料，且没有明确违规信息，应通过。
4. 不要因为没有年份、标题不完整、内容较短而拒绝。

【必须直接拒绝的内容（approved=false）】：
1. 明确包含已填写的个人隐私信息：真实姓名+学号、手机号、身份证号、邮箱、具体班级等。
   注意：空白填写项如“姓名：____”“学号：____”不算隐私，可通过。
2. 个人简历、求职材料、个人证书、私人笔记、日记。
3. 已完成的个人作业、个人实验报告、个人课设/毕设、个人申请表。
4. 违法、色情、暴力、政治敏感、广告营销内容。
5. 与学习完全无关的内容。

【允许通过的内容（approved=true）】：
1. 公共教材、课件、PPT、笔记整理、复习资料、学习提纲。
2. 公开试卷、题库、习题集、答案解析、课程练习资料。
3. 通用技术教程、编程资料、公开学术资料。
4. 空白模板或未填写个人信息的通用表格。

【输出要求，必须严格遵守】：
1. 只输出一个 JSON 对象，不要 Markdown，不要代码块，不要解释文字。
2. JSON 必须且只能包含 approved、reason、summary 三个字段，字段名必须使用英文，不能翻译成中文。
3. approved 必须是 JSON 布尔值 true 或 false，不能是字符串，不能输出 truetrue、falsefalse、True、False。
4. reason 简明说明通过或拒绝原因。
5. summary 用 10-30 个字概括资料；有年份就写年份，没有年份也可以不写，不能编造年份。

唯一允许的输出格式：
{{"approved": true, "reason": "这是课程学习资料，未发现已填写的个人隐私或违规内容", "summary": "课程复习资料"}}
"""


async def download_file_content(file_url: str) -> Optional[bytes]:
    """下载文件内容（支持待审本地文件 pending://、本地存储以及远程 URL）。"""
    from pathlib import Path
    from urllib.parse import unquote, urlparse
    from .qiniu_client import qiniu_client

    if file_url and file_url.startswith("pending://"):
        pending_name = Path(file_url[len("pending://"):]).name
        pending_path = Path(__file__).resolve().parent.parent.parent / "static" / "pending_uploads" / pending_name
        if pending_path.exists() and pending_path.is_file():
            return pending_path.read_bytes()
        return None

    if qiniu_client.is_local and file_url:
        parsed_path = urlparse(file_url).path if "://" in file_url else file_url.split("?", 1)[0]
        if parsed_path.startswith("/uploads/"):
            local_key = unquote(parsed_path[len("/uploads/"):])
            data = qiniu_client.read_local_file(local_key)
            if data is not None:
                return data

    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "*/*",
        }
        async with httpx.AsyncClient(timeout=60.0, follow_redirects=True, verify=False) as client:
            response = await client.get(file_url, headers=headers)
            if response.status_code == 200:
                print(f"文件下载成功，大小: {len(response.content)} 字节")
                return response.content
            else:
                print(f"文件下载HTTP错误: {response.status_code}, URL: {file_url}")
    except httpx.TimeoutException:
        print(f"文件下载超时: {file_url}")
    except Exception as e:
        print(f"文件下载异常: {type(e).__name__}: {e}")
    return None


def extract_text_from_pdf(content: bytes) -> str:
    """从PDF提取文本（优先使用pymupdf，备选PyPDF2）"""
    try:
        import fitz  # pymupdf
        doc = fitz.open(stream=content, filetype="pdf")
        text = ""
        for page_num in range(min(10, len(doc))):  # 最多读取前10页
            page = doc[page_num]
            text += page.get_text()
            if len(text) > 5000:
                break
        doc.close()
        if text.strip():
            return text[:5000]
    except Exception as e:
        print(f"pymupdf解析失败: {e}")
    
    try:
        import PyPDF2
        pdf_reader = PyPDF2.PdfReader(io.BytesIO(content))
        text = ""
        for page in pdf_reader.pages[:10]:  # 最多读取前10页
            text += page.extract_text() or ""
            if len(text) > 5000:
                break
        return text[:5000]
    except Exception as e:
        print(f"PyPDF2解析失败: {e}")
        return ""


def extract_text_from_docx(content: bytes) -> str:
    """从Word文档提取文本"""
    try:
        from docx import Document
        doc = Document(io.BytesIO(content))
        text = "\n".join([para.text for para in doc.paragraphs])
        if text.strip():
            return text[:5000]
        # 如果段落为空，尝试读取表格
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    text += cell.text + " "
        return text[:5000]
    except Exception as e:
        print(f"DOCX解析失败: {e}")
        return ""


def extract_text_from_doc(content: bytes) -> str:
    """从旧版Word文档(.doc OLE格式)提取文本"""
    try:
        import olefile
        ole = olefile.OleFileIO(io.BytesIO(content))
        if ole.exists('WordDocument'):
            try:
                word_data = ole.openstream('WordDocument').read()
                text_parts = []
                i = 0
                while i < len(word_data) - 1:
                    if word_data[i+1] == 0 and 32 <= word_data[i] < 127:
                        start = i
                        chars = []
                        while i < len(word_data) - 1 and word_data[i+1] == 0:
                            if 32 <= word_data[i] < 127 or word_data[i] in [10, 13, 9]:
                                chars.append(chr(word_data[i]))
                                i += 2
                            elif word_data[i] == 0:
                                i += 2
                            else:
                                break
                        if len(chars) > 5:
                            text_parts.append(''.join(chars))
                    else:
                        i += 1
                
                if not text_parts:
                    try:
                        decoded = word_data.decode('utf-16-le', errors='ignore')
                        filtered = ''.join(c for c in decoded if c.isprintable() or c in '\n\r\t ')
                        filtered = re.sub(r'\s+', ' ', filtered)
                        if len(filtered) > 100:
                            text_parts.append(filtered)
                    except:
                        pass
                
                if not text_parts:
                    ascii_text = ""
                    for byte in word_data:
                        if 32 <= byte < 127 or byte in [10, 13, 9]:
                            ascii_text += chr(byte)
                        elif ascii_text and len(ascii_text) > 3:
                            text_parts.append(ascii_text)
                            ascii_text = ""
                    if ascii_text and len(ascii_text) > 3:
                        text_parts.append(ascii_text)
                
                ole.close()
                
                if text_parts:
                    text = ' '.join(p for p in text_parts if len(p) > 10)
                    text = re.sub(r'[^\w\s\u4e00-\u9fff，。！？、；：""''（）【】]', ' ', text)
                    text = re.sub(r'\s+', ' ', text).strip()
                    if len(text) > 100:
                        return text[:5000]
            except Exception as e:
                print(f"WordDocument流解析失败: {e}")
        ole.close()
    except Exception as e:
        print(f"DOC(OLE)解析失败: {e}")
    
    try:
        for encoding in ['gbk', 'gb2312', 'utf-16-le', 'utf-8']:
            try:
                decoded = content.decode(encoding, errors='ignore')
                chinese = re.findall(r'[\u4e00-\u9fff]+', decoded)
                english = re.findall(r'[a-zA-Z]{3,}', decoded)
                if chinese or english:
                    text = ' '.join(chinese + english)
                    if len(text) > 100:
                        return text[:5000]
            except:
                continue
    except:
        pass
    
    return ""


def extract_text_from_txt(content: bytes) -> str:
    """从文本文件提取内容"""
    try:
        for encoding in ['utf-8', 'gbk', 'gb2312', 'latin-1']:
            try:
                return content.decode(encoding)[:5000]
            except:
                continue
    except Exception as e:
        print(f"TXT解析失败: {e}")
    return ""


async def extract_file_content(file_url: str, file_type: str, filename: str) -> str:
    """下载并提取文件内容"""
    content = await download_file_content(file_url)
    if not content:
        print(f"文件下载失败: {file_url}")
        return ""
    
    ext = filename.split('.')[-1].lower() if '.' in filename else ''
    file_type_lower = (file_type or '').lower()
    
    # 跳过媒体文件（音频、视频、图片）
    media_extensions = ['mp3', 'mp4', 'avi', 'mov', 'flv', 'wmv', 'mkv', 'wav', 'flac', 'aac', 'm4a', 'ogg', 
                       'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tiff']
    media_types = ['audio', 'video', 'image']
    
    if ext in media_extensions or any(media_type in file_type_lower for media_type in media_types):
        print(f"跳过媒体文件内容提取: {filename}")
        return ""
    
    if ext == 'pdf' or 'pdf' in file_type_lower or content[:4] == b'%PDF':
        return extract_text_from_pdf(content)
    
    if ext == 'docx' or 'wordprocessingml' in file_type_lower or (content[:2] == b'PK' and ('word' in file_type_lower or 'document' in file_type_lower or 'officedocument' in file_type_lower)):
        text = extract_text_from_docx(content)
        if text: return text
    
    if ext == 'doc' or 'msword' in file_type_lower or content[:4] == b'\xd0\xcf\x11\xe0':
        text = extract_text_from_doc(content)
        if text:
            chinese_count = len(re.findall(r'[\u4e00-\u9fff]', text))
            english_count = len(re.findall(r'[a-zA-Z]', text))
            if (chinese_count + english_count) > len(text) * 0.3:
                return text
        return ""
    
    if ext in ['ppt', 'pptx'] or 'presentation' in file_type_lower or 'powerpoint' in file_type_lower:
        return ""
    
    if ext in ['txt', 'md', 'py', 'js', 'java', 'c', 'cpp', 'h', 'html', 'css', 'json', 'xml']:
        return extract_text_from_txt(content)
    
    if content[:4] == b'%PDF':
        return extract_text_from_pdf(content)
    
    if content[:2] == b'PK':
        text = extract_text_from_docx(content)
        if text: return text
    
    if content[:4] == b'\xd0\xcf\x11\xe0':
        text = extract_text_from_doc(content)
        if text: return text
    
    text = extract_text_from_txt(content)
    if text and len(text.strip()) > 50:
        return text
    
    return ""


def _extract_json_object(text: str) -> Optional[dict]:
    """从模型回复中尽量提取 JSON，兼容 ```json、前后解释文字和重复内容。"""
    if not text:
        return None

    candidates = []
    cleaned = text.strip()
    fenced = re.findall(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned, flags=re.IGNORECASE)
    candidates.extend(fenced)
    candidates.append(cleaned)

    # 兜底：从第一个 { 开始做括号配平，避免 split("```") 抽错段落。
    start = cleaned.find("{")
    while start != -1:
        depth = 0
        in_string = False
        escape_next = False
        for idx in range(start, len(cleaned)):
            ch = cleaned[idx]
            if in_string:
                if escape_next:
                    escape_next = False
                elif ch == "\\":
                    escape_next = True
                elif ch == '"':
                    in_string = False
                continue
            if ch == '"':
                in_string = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    candidates.append(cleaned[start:idx + 1])
                    break
        start = cleaned.find("{", start + 1)

    for candidate in candidates:
        candidate = candidate.strip()
        if candidate.lower().startswith("json"):
            candidate = candidate[4:].strip()
        if not candidate:
            continue
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            try:
                parsed = ast.literal_eval(candidate)
                if isinstance(parsed, dict):
                    return parsed
            except (ValueError, SyntaxError):
                pass

            normalized = candidate
            normalized = normalized.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
            normalized = re.sub(r"'([^']*)'\s*:", r'"\1":', normalized)
            normalized = re.sub(r":\s*'([^']*)'", r': "\1"', normalized)
            normalized = re.sub(r"\bTrue\b", "true", normalized)
            normalized = re.sub(r"\bFalse\b", "false", normalized)
            try:
                parsed = json.loads(normalized)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                continue
    return None


def _infer_review_from_text(text: str) -> Optional[dict]:
    """模型没按 JSON 返回时，根据明显关键词兜底推断审核结果。"""
    if not text:
        return None

    compact = re.sub(r"\s+", " ", text.strip())
    lower_text = compact.lower()
    reject_keywords = [
        "approved=false", "approved: false", '"approved": false', "不通过", "拒绝",
        "未通过", "不合格", "个人信息", "隐私", "学号", "手机号", "身份证",
        "申请表", "简历", "个人作业", "实验报告"
    ]
    approve_keywords = [
        "approved=true", "approved: true", '"approved": true', "审核通过", "可以通过",
        "允许通过", "合格", "公共资料", "公开资料", "空白试卷", "题库", "教材", "课件"
    ]

    if any(keyword in lower_text or keyword in compact for keyword in reject_keywords):
        return {
            "approved": False,
            "reason": compact[:300] or "AI判断资料不符合审核要求",
            "summary": "AI审核未通过"
        }
    if any(keyword in lower_text or keyword in compact for keyword in approve_keywords):
        return {
            "approved": True,
            "reason": compact[:300] or "AI判断资料可通过审核",
            "summary": "AI审核通过资料"
        }
    return None


async def review_file(filename: str, description: str, category: str, file_type: str, file_size: int, file_url: str = None) -> Tuple[bool, str, str]:
    """
    使用 AI 审核文件
    返回: (是否通过, 原因, 内容摘要)
    """
    if not settings.AI_API_KEY:
        return None, "AI审核未配置，需人工审核", ""
    
    if file_size < 1024:
        size_str = f"{file_size} B"
    elif file_size < 1024 * 1024:
        size_str = f"{file_size / 1024:.1f} KB"
    else:
        size_str = f"{file_size / (1024 * 1024):.1f} MB"
    
    file_content = ""
    if file_url:
        print(f"正在下载并解析文件内容: {filename}")
        file_content = await extract_file_content(file_url, file_type, filename)
        if file_content:
            print(f"成功提取文件内容，长度: {len(file_content)} 字符")
        else:
            print(f"无法提取文件内容，将使用元信息审核")
    
    if file_content and len(file_content.strip()) > 50:
        prompt = CONTENT_REVIEW_PROMPT.format(
            filename=filename,
            description=description or "无描述",
            content=file_content[:5000]
        )
        system_msg = "你是学习资料共享平台的资料审核助手。请优先判断是否为公共学习资料，只有发现明确违规或已填写个人隐私时才拒绝。必须只输出一个合法JSON对象。"
    else:
        prompt = BASIC_REVIEW_PROMPT.format(
            filename=filename,
            description=description or "无描述",
            category=category or "未分类",
            file_type=file_type or "未知",
            file_size=size_str
        )
        system_msg = "你是学习资料共享平台的资料审核助手。请根据文件名、分类、描述判断是否为公共学习资料，内容缺失或乱码时不要直接拒绝。必须只输出一个合法JSON对象。"
    
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                settings.AI_CHAT_COMPLETIONS_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": system_msg},
                        {"role": "user", "content": prompt}
                    ],
                    "temperature": 0,
                    "max_tokens": 500,
                    "response_format": {"type": "json_object"}
                }
            )
            
            if response.status_code != 200:
                print(f"AI审核请求失败: {response.status_code} - {response.text}")
                return None, "AI审核服务异常，需人工审核", ""
            
            result = response.json()
            content = result.get("choices", [{}])[0].get("message", {}).get("content", "")
            
            try:
                raw_content = content.strip()
                review_result = _extract_json_object(raw_content)
                if not review_result:
                    raise json.JSONDecodeError("No JSON object found", raw_content, 0)

                review_result = _normalize_review_result_keys(review_result)
                parsed_result = AIReviewResult.model_validate(review_result)
                approved = parsed_result.approved
                reason = parsed_result.reason.strip()
                summary = parsed_result.summary.strip()
                
                if file_content and len(file_content.strip()) > 50:
                    reason = f"[已读取内容] {reason}"
                
                return approved, reason, summary
                
            except (json.JSONDecodeError, ValidationError) as e:
                snippet = (content or "").strip().replace("\n", " ")[:800]
                print(f"AI返回格式错误: {snippet}; error={e}")
                return None, f"AI审核结果格式不符合要求，需人工审核。原始返回: {snippet or '空响应'}", ""
                
    except Exception as e:
        print(f"AI审核异常: {e}")
        return None, f"AI审核异常: {str(e)}", ""
