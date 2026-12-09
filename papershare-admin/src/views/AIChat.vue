<template>
  <div class="ai-chat">
    <el-row :gutter="20">
      <!-- 聊天区域 -->
      <el-col :xs="24" :lg="16">
        <el-card class="chat-card">
          <template #header>
            <div class="chat-header">
              <div class="assistant-info">
                <el-avatar :size="40" src="https://love.mytx.fun/825771889669574656.gif" />
                <div class="assistant-detail">
                  <span class="name">管理助手</span>
                  <span class="status online">在线</span>
                </div>
              </div>
              <div class="header-actions">
                <el-button class="mobile-history-btn" text @click="showHistoryDrawer = true">
                  <el-icon><Clock /></el-icon>
                </el-button>
                <el-button type="danger" size="small" plain @click="clearHistory">
                  <el-icon><Delete /></el-icon> <span class="btn-text">清空对话</span>
                </el-button>
              </div>
            </div>
          </template>
          
          <!-- 消息列表 -->
          <div class="messages" ref="messagesRef">
            <div class="welcome" v-if="messages.length === 0">
              <el-avatar :size="60" src="https://love.mytx.fun/825771889669574656.gif" />
              <h3>你好，我是管理助手</h3>
              <p>我可以帮你管理系统、执行操作、分析文件。直接告诉我你想做什么：</p>
              <div class="examples">
                <div class="example-item" @click="useExample('给用户张三加100积分')">给用户张三加100积分</div>
                <div class="example-item" @click="useExample('查看系统统计数据')">查看系统统计数据</div>
                <div class="example-item" @click="useExample('查看待审核文件')">查看待审核文件</div>
                <div class="example-item" @click="useExample('搜索用户test')">搜索用户test</div>
              </div>
            </div>
            
            <div v-for="(msg, idx) in messages" :key="idx" :class="['message', msg.role]">
              <el-avatar 
                :size="32" 
                :src="msg.role === 'user' ? (adminUser?.avatar || defaultAvatar) : 'https://love.mytx.fun/825771889669574656.gif'" 
              />
              <div class="bubble">
                <div class="attachment" v-if="msg.attachment">
                  <el-icon><Document /></el-icon>
                  <span>{{ msg.attachment.name }}</span>
                </div>
                <div class="content" v-html="formatContent(msg.content)"></div>
                <div class="time">{{ msg.time }}</div>
              </div>
            </div>
            
            <div class="message assistant" v-if="loading">
              <el-avatar :size="32" src="https://love.mytx.fun/825771889669574656.gif" />
              <div class="bubble">
                <div class="typing">
                  <span></span><span></span><span></span>
                </div>
              </div>
            </div>
          </div>
          
          <!-- 文件预览 -->
          <div class="file-preview" v-if="selectedFile">
            <div class="file-info">
              <el-icon><Document /></el-icon>
              <span class="file-name">{{ selectedFile.name }}</span>
              <span class="file-size">{{ formatFileSize(selectedFile.size) }}</span>
            </div>
            <el-button type="danger" text size="small" @click="removeFile">
              <el-icon><Close /></el-icon>
            </el-button>
          </div>
          
          <!-- 输入区域 - 美化版 -->
          <div class="input-area">
            <div class="input-container">
              <div class="input-main">
                <el-input
                  v-model="inputText"
                  type="textarea"
                  :autosize="{ minRows: 1, maxRows: 5 }"
                  placeholder="输入指令或问题..."
                  :disabled="loading"
                  @keydown.enter.exact.prevent="sendMessage"
                  resize="none"
                  class="chat-input"
                />
              </div>
              <div class="input-actions">
                <el-tooltip content="上传文件" placement="top">
                  <el-button class="action-btn upload-btn" circle @click="triggerUpload" :disabled="loading">
                    <el-icon :size="18"><UploadFilled /></el-icon>
                  </el-button>
                </el-tooltip>
                <input 
                  type="file" 
                  ref="fileInputRef" 
                  @change="handleFileSelect" 
                  style="display: none"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar"
                />
                <el-button 
                  class="action-btn send-btn" 
                  type="primary" 
                  circle 
                  :loading="loading" 
                  @click="sendMessage"
                  :disabled="!inputText.trim() && !selectedFile"
                >
                  <el-icon :size="18"><Promotion /></el-icon>
                </el-button>
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <!-- 历史对话 - 桌面端 -->
      <el-col :xs="0" :lg="8" class="desktop-sidebar">
        <el-card class="history-card">
          <template #header>
            <div class="history-header">
              <span>历史对话</span>
              <el-button type="primary" size="small" text @click="newChat">
                <el-icon><Plus /></el-icon> 新对话
              </el-button>
            </div>
          </template>
          <div class="history-list" v-if="chatHistory.length > 0">
            <div 
              v-for="(chat, idx) in chatHistory" 
              :key="idx" 
              :class="['history-item', { active: currentChatId === chat.id }]"
              @click="loadChat(chat)"
            >
              <div class="history-title">{{ chat.title }}</div>
              <div class="history-time">{{ chat.time }}</div>
              <el-button 
                class="history-delete" 
                type="danger" 
                text 
                size="small"
                @click.stop="deleteChat(idx)"
              >
                <el-icon><Delete /></el-icon>
              </el-button>
            </div>
          </div>
          <div class="history-empty" v-else>
            <p>暂无历史对话</p>
          </div>
        </el-card>
        
        <el-card class="help-card">
          <template #header>
            <span>使用说明</span>
          </template>
          <div class="help-content">
            <p>AI助手可以帮你执行以下操作：</p>
            <ul>
              <li>查询系统数据和统计</li>
              <li>管理用户积分（支持用户名）</li>
              <li>删除文件</li>
              <li>封禁/解封用户</li>
              <li>分析上传的文件</li>
            </ul>
            <p>直接用自然语言描述你的需求即可。</p>
          </div>
        </el-card>
      </el-col>
    </el-row>
    
    <!-- 历史对话 - 手机端抽屉 -->
    <el-drawer
      v-model="showHistoryDrawer"
      title="历史对话"
      direction="rtl"
      size="80%"
      class="history-drawer"
    >
      <div class="drawer-actions">
        <el-button type="primary" @click="newChat(); showHistoryDrawer = false">
          <el-icon><Plus /></el-icon> 新对话
        </el-button>
      </div>
      <div class="history-list" v-if="chatHistory.length > 0">
        <div 
          v-for="(chat, idx) in chatHistory" 
          :key="idx" 
          :class="['history-item', { active: currentChatId === chat.id }]"
          @click="loadChat(chat); showHistoryDrawer = false"
        >
          <div class="history-title">{{ chat.title }}</div>
          <div class="history-time">{{ chat.time }}</div>
          <el-button 
            class="history-delete" 
            type="danger" 
            text 
            size="small"
            @click.stop="deleteChat(idx)"
          >
            <el-icon><Delete /></el-icon>
          </el-button>
        </div>
      </div>
      <div class="history-empty" v-else>
        <el-empty description="暂无历史对话" />
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, Promotion, Document, UploadFilled, Close, Plus, Clock } from '@element-plus/icons-vue'
import { adminApi } from '../api'

const defaultAvatar = 'https://love.mytx.fun/833718476714676224.jpeg'
const adminUser = computed(() => {
  const str = localStorage.getItem('admin_user')
  return str ? JSON.parse(str) : null
})

const messagesRef = ref(null)
const inputText = ref('')
const loading = ref(false)
const messages = ref([])
const fileInputRef = ref(null)
const selectedFile = ref(null)
const chatHistory = ref([])
const currentChatId = ref(null)
const showHistoryDrawer = ref(false)

// 加载历史对话
onMounted(() => {
  const saved = localStorage.getItem('ai_chat_history')
  if (saved) {
    try {
      chatHistory.value = JSON.parse(saved)
    } catch (e) {
      chatHistory.value = []
    }
  }
})

// 保存历史对话
const saveHistory = () => {
  localStorage.setItem('ai_chat_history', JSON.stringify(chatHistory.value))
}

const formatContent = (content) => {
  return content
    .replace(/\n/g, '<br>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
}

const formatFileSize = (bytes) => {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

const triggerUpload = () => {
  fileInputRef.value?.click()
}

const handleFileSelect = (e) => {
  const file = e.target.files?.[0]
  if (file) {
    if (file.size > 10 * 1024 * 1024) {
      ElMessage.warning('文件大小不能超过10MB')
      return
    }
    selectedFile.value = file
  }
  e.target.value = ''
}

const removeFile = () => {
  selectedFile.value = null
}

const scrollToBottom = () => {
  nextTick(() => {
    if (messagesRef.value) {
      messagesRef.value.scrollTop = messagesRef.value.scrollHeight
    }
  })
}

const getTime = () => {
  const now = new Date()
  return `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`
}

const getDateStr = () => {
  const now = new Date()
  return `${now.getMonth() + 1}/${now.getDate()} ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`
}

const useExample = (text) => {
  inputText.value = text
}

const sendMessage = async () => {
  const text = inputText.value.trim()
  const file = selectedFile.value
  
  if (!text && !file) return
  if (loading.value) return
  
  const userMsg = { 
    role: 'user', 
    content: text || (file ? `请分析这个文件：${file.name}` : ''), 
    time: getTime(),
    attachment: file ? { name: file.name, size: file.size } : null
  }
  messages.value.push(userMsg)
  inputText.value = ''
  scrollToBottom()
  
  loading.value = true
  try {
    if (file) {
      const formData = new FormData()
      formData.append('file', file)
      selectedFile.value = null
      
      const res = await adminApi.aiChatWithFile(formData, text)
      messages.value.push({ role: 'assistant', content: res.reply, time: getTime() })
    } else {
      const history = messages.value.slice(0, -1).map(m => ({ role: m.role, content: m.content }))
      const res = await adminApi.aiChat(text, history)
      messages.value.push({ role: 'assistant', content: res.reply, time: getTime() })
    }
    
    // 保存到历史
    updateCurrentChat()
  } catch (e) {
    messages.value.push({ role: 'assistant', content: '抱歉，执行出错了。', time: getTime() })
  }
  loading.value = false
  scrollToBottom()
}

const updateCurrentChat = () => {
  if (messages.value.length === 0) return
  
  const title = messages.value[0]?.content?.slice(0, 20) + (messages.value[0]?.content?.length > 20 ? '...' : '')
  
  if (currentChatId.value) {
    const idx = chatHistory.value.findIndex(c => c.id === currentChatId.value)
    if (idx !== -1) {
      chatHistory.value[idx].messages = [...messages.value]
      chatHistory.value[idx].title = title
    }
  } else {
    const newChat = {
      id: Date.now(),
      title,
      time: getDateStr(),
      messages: [...messages.value]
    }
    chatHistory.value.unshift(newChat)
    currentChatId.value = newChat.id
    if (chatHistory.value.length > 20) {
      chatHistory.value = chatHistory.value.slice(0, 20)
    }
  }
  saveHistory()
}

const newChat = () => {
  messages.value = []
  currentChatId.value = null
}

const loadChat = (chat) => {
  currentChatId.value = chat.id
  messages.value = [...chat.messages]
  scrollToBottom()
}

const deleteChat = (idx) => {
  const chat = chatHistory.value[idx]
  if (chat.id === currentChatId.value) {
    messages.value = []
    currentChatId.value = null
  }
  chatHistory.value.splice(idx, 1)
  saveHistory()
}

const clearHistory = () => {
  ElMessageBox.confirm('确定要清空当前对话吗？', '提示', { type: 'warning' })
    .then(() => {
      messages.value = []
      currentChatId.value = null
      ElMessage.success('对话已清空')
    })
    .catch(() => {})
}
</script>

<style scoped>
.chat-card { height: calc(100vh - 130px); display: flex; flex-direction: column; }
.chat-card :deep(.el-card__body) { flex: 1; display: flex; flex-direction: column; padding: 0; overflow: hidden; }

.chat-header { display: flex; justify-content: space-between; align-items: center; }
.header-actions { display: flex; align-items: center; gap: 8px; }
.mobile-history-btn { display: none; font-size: 20px; }
.assistant-info { display: flex; align-items: center; gap: 12px; }
.assistant-detail { display: flex; flex-direction: column; }
.assistant-detail .name { font-weight: 600; font-size: 15px; }
.assistant-detail .status { font-size: 12px; color: var(--el-text-color-secondary); }
.assistant-detail .status.online::before { content: ''; display: inline-block; width: 8px; height: 8px; background: #67c23a; border-radius: 50%; margin-right: 4px; }

.messages { flex: 1; overflow-y: auto; padding: 20px; }

.welcome { text-align: center; padding: 40px 20px; }
.welcome h3 { margin: 16px 0 8px; color: var(--el-text-color-primary); }
.welcome p { color: var(--el-text-color-secondary); margin-bottom: 16px; }
.examples { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: 400px; margin: 0 auto; }
.example-item { padding: 10px 16px; background: var(--el-fill-color); border-radius: 20px; font-size: 13px; color: var(--el-text-color-regular); cursor: pointer; transition: all 0.2s; }
.example-item:hover { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }

.message { display: flex; gap: 10px; margin-bottom: 16px; }
.message.user { flex-direction: row-reverse; }
.message .bubble { max-width: 70%; }
.message.user .bubble { background: var(--el-color-primary); color: #fff; border-radius: 16px 16px 4px 16px; }
.message.assistant .bubble { background: var(--el-fill-color); border-radius: 16px 16px 16px 4px; }
.bubble .content { padding: 12px 16px; line-height: 1.6; }
.bubble .time { font-size: 11px; color: var(--el-text-color-placeholder); padding: 0 16px 8px; }
.message.user .bubble .time { text-align: right; color: rgba(255,255,255,0.7); }
.bubble .attachment { display: flex; align-items: center; gap: 6px; padding: 8px 16px 0; font-size: 13px; opacity: 0.8; }

.typing { display: flex; gap: 4px; padding: 16px; }
.typing span { width: 8px; height: 8px; background: var(--el-text-color-placeholder); border-radius: 50%; animation: typing 1.4s infinite; }
.typing span:nth-child(2) { animation-delay: 0.2s; }
.typing span:nth-child(3) { animation-delay: 0.4s; }
@keyframes typing { 0%, 60%, 100% { transform: translateY(0); } 30% { transform: translateY(-6px); } }

.file-preview { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; background: var(--el-fill-color-light); border-top: 1px solid var(--el-border-color-light); }
.file-info { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--el-text-color-regular); }
.file-name { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.file-size { color: var(--el-text-color-secondary); }

/* 美化后的输入区域 */
.input-area { padding: 16px; border-top: 1px solid var(--el-border-color-light); background: var(--el-bg-color); }
.input-container { display: flex; align-items: flex-end; gap: 12px; background: var(--el-fill-color); border-radius: 24px; padding: 8px 8px 8px 20px; border: 1px solid var(--el-border-color-light); transition: all 0.3s; }
.input-container:focus-within { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px var(--el-color-primary-light-8); }
.input-main { flex: 1; min-width: 0; }
.chat-input :deep(.el-textarea__inner) { 
  background: transparent; 
  box-shadow: none; 
  padding: 8px 0; 
  min-height: 24px !important; 
  line-height: 24px;
  font-size: 14px;
  border: none;
}
.chat-input :deep(.el-textarea__inner):focus { box-shadow: none; }
.input-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.action-btn { width: 40px; height: 40px; }
.upload-btn { background: var(--el-fill-color-darker); color: var(--el-text-color-regular); border: none; }
.upload-btn:hover { background: var(--el-fill-color-dark); color: var(--el-color-primary); }
.send-btn { background: var(--el-color-primary); border: none; }
.send-btn:disabled { background: var(--el-fill-color-darker); color: var(--el-text-color-placeholder); }

.history-card { margin-bottom: 16px; }
.history-header { display: flex; justify-content: space-between; align-items: center; }
.history-list { max-height: 300px; overflow-y: auto; }
.history-item { position: relative; padding: 12px; border-radius: 8px; cursor: pointer; transition: all 0.2s; margin-bottom: 8px; background: var(--el-fill-color-light); }
.history-item:hover { background: var(--el-fill-color); }
.history-item.active { background: var(--el-color-primary-light-9); border-left: 3px solid var(--el-color-primary); }
.history-title { font-size: 13px; color: var(--el-text-color-primary); margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 24px; }
.history-time { font-size: 11px; color: var(--el-text-color-placeholder); }
.history-delete { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); opacity: 0; }
.history-item:hover .history-delete { opacity: 1; }
.history-empty { text-align: center; padding: 20px; color: var(--el-text-color-placeholder); }

.help-card .help-content { font-size: 13px; color: var(--el-text-color-regular); line-height: 1.8; }
.help-card .help-content p { margin: 0 0 8px; }
.help-card .help-content ul { margin: 0; padding-left: 20px; }
.help-card .help-content li { margin-bottom: 4px; }

/* 抽屉样式 */
.drawer-actions { margin-bottom: 16px; }
.history-drawer .history-list { max-height: none; }
.history-drawer .history-item { margin-bottom: 12px; }

/* 手机端适配 */
@media (max-width: 992px) {
  .chat-card { height: calc(100vh - 120px); }
  .messages { max-height: none; flex: 1; }
  .desktop-sidebar { display: none; }
  .mobile-history-btn { display: flex; }
  .btn-text { display: none; }
  .input-container { padding: 6px 6px 6px 16px; }
  .action-btn { width: 36px; height: 36px; }
  .example-item { padding: 8px 12px; font-size: 12px; }
}
</style>
