"""
评论 AI 审核模块
"""
import httpx
import json
from typing import Optional, Dict
from app.core.config import settings

COMMENT_REVIEW_PROMPT = """你是一个评论审核助手，负责审核用户对学习资料的评论。

评论内容：{content}
是否为举报评论：{is_report}

请判断这条评论是否存在以下问题：
1. 辱骂、人身攻击、歧视性言论
2. 色情、暴力、违法内容
3. 广告、垃圾信息
4. 无意义的刷屏内容

如果是举报评论（is_report=true），还需要判断：
- 用户是否在反映文件内容不符实、虚假、误导
- 用户是否在反映文件存在版权问题
- 用户是否在反映文件包含不当内容

请严格按照以下JSON格式回复：
{{
    "is_inappropriate": true/false,  // 评论本身是否不当
    "reason": "原因说明",
    "should_flag_file": true/false  // 是否需要将文件下架待审核（仅当举报内容合理时为true）
}}
"""

async def review_comment(content: str, is_report: bool = False) -> Optional[Dict]:
    """
    AI审核评论
    返回: {"is_inappropriate": bool, "reason": str, "should_flag_file": bool}
    """
    if not settings.AI_API_KEY:
        return None
    
    prompt = COMMENT_REVIEW_PROMPT.format(
        content=content,
        is_report="true" if is_report else "false"
    )
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                settings.AI_CHAT_COMPLETIONS_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": "你是一个评论审核助手，只输出JSON格式的审核结果。"},
                        {"role": "user", "content": prompt}
                    ],
                    "temperature": 0.1,
                    "max_tokens": 200
                }
            )
            
            if response.status_code != 200:
                print(f"评论审核请求失败: {response.status_code}")
                return None
            
            result = response.json()
            ai_content = result.get("choices", [{}])[0].get("message", {}).get("content", "")
            
            # 解析JSON
            ai_content = ai_content.strip()
            if ai_content.startswith("```"):
                ai_content = ai_content.split("```")[1]
                if ai_content.startswith("json"):
                    ai_content = ai_content[4:]
            
            return json.loads(ai_content)
            
    except Exception as e:
        print(f"评论审核异常: {e}")
        return None
