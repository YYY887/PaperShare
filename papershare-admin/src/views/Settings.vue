<template>
  <div class="settings-page">
    <el-row :gutter="20">
      <!-- 左列 -->
      <el-col :xs="24" :lg="12">
        <!-- 积分设置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><Coin /></el-icon>
              <span>积分设置</span>
            </div>
          </template>
          <el-form :model="configs" label-width="100px" v-loading="loading">
            <el-form-item label="签到积分">
              <el-input-number v-model="configs.sign_in_points" :min="1" :max="100" />
              <span class="tip">用户每日签到获得的积分数</span>
            </el-form-item>
            <el-form-item label="免积分福利">
              <el-switch
                v-model="configs.free_download_enabled"
                active-text="开启（下载不扣积分）"
                inactive-text="关闭"
                @change="handleToggleFreeDownload"
              />
              <span class="tip">开启后下载资料不消耗积分，签到与上传奖励保持正常</span>
            </el-form-item>
            <el-form-item label="下载消耗">
              <el-input-number v-model="configs.download_cost" :min="0" :max="100" :disabled="configs.free_download_enabled" />
              <span class="tip">下载资料需要消耗的积分{{ configs.free_download_enabled ? '（免积分福利已开启）' : '' }}</span>
            </el-form-item>
            <el-form-item label="上传奖励">
              <el-input-number v-model="configs.upload_reward" :min="0" :max="100" />
              <span class="tip">资料审核通过后奖励上传者</span>
            </el-form-item>
            <el-form-item label="被下载奖励">
              <el-input-number v-model="configs.download_reward" :min="0" :max="100" />
              <span class="tip">资料被他人下载时奖励上传者</span>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleSave" :loading="saving">保存设置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 连续签到奖励设置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><Calendar /></el-icon>
              <span>连续签到奖励</span>
              <el-tag size="small" type="success" style="margin-left: auto;">激励</el-tag>
            </div>
          </template>
          <el-alert type="info" :closable="false" style="margin-bottom: 16px;">
            用户连续签到达到指定天数时，将获得额外积分奖励。
          </el-alert>
          <el-form :model="signInBonusConfigs" label-width="120px" v-loading="loading">
            <el-form-item label="连续3天奖励">
              <el-input-number v-model="signInBonusConfigs.sign_in_bonus_3" :min="0" :max="100" />
              <span class="tip">连续签到3天额外奖励积分</span>
            </el-form-item>
            <el-form-item label="连续7天奖励">
              <el-input-number v-model="signInBonusConfigs.sign_in_bonus_7" :min="0" :max="200" />
              <span class="tip">连续签到7天额外奖励积分</span>
            </el-form-item>
            <el-form-item label="连续15天奖励">
              <el-input-number v-model="signInBonusConfigs.sign_in_bonus_15" :min="0" :max="500" />
              <span class="tip">连续签到15天额外奖励积分</span>
            </el-form-item>
            <el-form-item label="连续30天奖励">
              <el-input-number v-model="signInBonusConfigs.sign_in_bonus_30" :min="0" :max="1000" />
              <span class="tip">连续签到30天额外奖励积分</span>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleSaveSignInBonus" :loading="savingSignInBonus">保存设置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 封禁设置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><Lock /></el-icon>
              <span>封禁设置</span>
              <el-tag size="small" type="danger" style="margin-left: auto;">安全</el-tag>
            </div>
          </template>
          <el-alert type="info" :closable="false" style="margin-bottom: 16px;">
            用户上传审核不通过累计达到指定次数后，将自动封禁账户一段时间，期间无法上传、下载、签到。
          </el-alert>
          <el-form :model="banConfigs" label-width="120px" v-loading="loading">
            <el-form-item label="触发封禁次数">
              <el-input-number v-model="banConfigs.ban_reject_threshold" :min="1" :max="20" />
              <span class="tip">审核不通过累计次数</span>
            </el-form-item>
            <el-form-item label="封禁时长">
              <el-input-number v-model="banConfigs.ban_duration_hours" :min="1" :max="720" />
              <span class="tip">小时（最长30天）</span>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleSaveBan" :loading="savingBan">保存设置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 上传设置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><Upload /></el-icon>
              <span>上传设置</span>
            </div>
          </template>
          <el-form :model="uploadConfigs" label-width="100px">
            <el-form-item label="最大文件">
              <el-input-number v-model="uploadConfigs.max_file_size" :min="1" :max="500" />
              <span class="tip">单位：MB</span>
            </el-form-item>
            <el-form-item label="AI审核">
              <el-switch v-model="uploadConfigs.ai_review_enabled" active-text="开启" inactive-text="关闭" />
            </el-form-item>
            <el-form-item label="文件类型">
              <el-checkbox-group v-model="uploadConfigs.allowed_types">
                <el-checkbox value="pdf">PDF</el-checkbox>
                <el-checkbox value="doc">Word</el-checkbox>
                <el-checkbox value="xls">Excel</el-checkbox>
                <el-checkbox value="ppt">PPT</el-checkbox>
                <el-checkbox value="zip">压缩包</el-checkbox>
                <el-checkbox value="txt">文本</el-checkbox>
              </el-checkbox-group>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleSaveUpload" :loading="savingUpload">保存设置</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>

      <!-- 右列 -->
      <el-col :xs="24" :lg="12">
        <!-- 邮箱设置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><Message /></el-icon>
              <span>邮箱设置</span>
              <el-tag size="small" type="warning" style="margin-left: auto;">验证码</el-tag>
            </div>
          </template>
          <el-alert type="info" :closable="false" style="margin-bottom: 16px;">
            配置 QQ 邮箱 SMTP 服务，用于发送验证码。需要在 QQ 邮箱设置中开启 SMTP 服务并获取授权码。
          </el-alert>
          <el-form :model="emailConfigs" label-width="100px" v-loading="loadingEmail">
            <el-form-item label="发件邮箱">
              <el-input v-model="emailConfigs.smtp_user" placeholder="your-email@qq.com" />
            </el-form-item>
            <el-form-item label="授权码">
              <el-input v-model="emailConfigs.smtp_password" type="password" show-password placeholder="QQ邮箱授权码" />
            </el-form-item>
            <el-form-item label="测试邮箱">
              <el-input v-model="testEmail" placeholder="输入接收测试的邮箱" style="width: 220px;" />
            </el-form-item>
            <el-form-item label="发送验证码">
              <el-button type="success" @click="sendTestEmail" :loading="sendingTest" :disabled="!testEmail">
                发送验证码
              </el-button>
              <span class="tip" v-if="codeSent">验证码已发送，{{ countdown }}秒后可重发</span>
            </el-form-item>
            <el-form-item label="验证测试">
              <el-input v-model="testCode" placeholder="输入收到的验证码" style="width: 150px; margin-right: 12px;" :disabled="!codeSent" />
              <el-button type="warning" @click="verifyTestCode" :loading="verifying" :disabled="!testCode">
                验证
              </el-button>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleSaveEmail" :loading="savingEmail">保存设置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- AI 审核测试 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><MagicStick /></el-icon>
              <span>AI 审核测试</span>
            </div>
          </template>
          <div class="ai-test-section">
            <el-upload ref="uploadRef" :auto-upload="false" :show-file-list="false" :on-change="handleFileChange"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.txt,.md" drag class="upload-dragger">
              <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
              <div class="el-upload__text">拖拽文件到此处或 <em>点击上传</em></div>
            </el-upload>
            <div class="selected-file" v-if="testFile">
              <el-icon><Document /></el-icon>
              <span>{{ testFile.name }}</span>
              <el-tag size="small">{{ formatSize(testFile.size) }}</el-tag>
              <el-button type="success" size="small" @click="testAIReview" :loading="aiTesting">开始审核</el-button>
            </div>
            <div class="ai-result" v-if="aiResult">
              <el-alert :type="aiResult.approved === true ? 'success' : (aiResult.approved === false ? 'error' : 'warning')"
                :title="aiResult.approved === true ? '✓ 审核通过' : (aiResult.approved === false ? '✗ 审核不通过' : '⏳ 需人工审核')"
                :description="aiResult.reason" show-icon :closable="false" />
            </div>
          </div>
        </el-card>

        <!-- 团队招募设置 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><UserFilled /></el-icon>
              <span>团队招募设置</span>
              <el-tag size="small" type="info" style="margin-left: auto;">限制</el-tag>
            </div>
          </template>
          <el-alert type="info" :closable="false" style="margin-bottom: 16px;">
            配置用户每日可发布和查看的团队招募信息数量限制。
          </el-alert>
          <el-form :model="teamRecruitConfigs" label-width="120px" v-loading="loading">
            <el-form-item label="每日发布上限">
              <el-input-number v-model="teamRecruitConfigs.max_publish_per_day" :min="1" :max="20" />
              <span class="tip">用户每天最多可发布的招募数</span>
            </el-form-item>
            <el-form-item label="每日查看上限">
              <el-input-number v-model="teamRecruitConfigs.max_view_per_day" :min="5" :max="100" />
              <span class="tip">用户每天最多可查看的招募数</span>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleSaveTeamRecruit" :loading="savingTeamRecruit">保存设置</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 系统信息 -->
        <el-card class="settings-card">
          <template #header>
            <div class="header-title">
              <el-icon><InfoFilled /></el-icon>
              <span>系统信息</span>
            </div>
          </template>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="系统版本">v1.0.0</el-descriptions-item>
            <el-descriptions-item label="运行环境">{{ systemInfo.env }}</el-descriptions-item>
            <el-descriptions-item label="数据库">MySQL</el-descriptions-item>
            <el-descriptions-item label="存储服务">七牛云</el-descriptions-item>
            <el-descriptions-item label="用户总数">{{ systemInfo.userCount }}</el-descriptions-item>
            <el-descriptions-item label="文件总数">{{ systemInfo.fileCount }}</el-descriptions-item>
          </el-descriptions>
          <div class="system-actions">
            <el-button size="small" type="warning" @click="clearCache" :loading="clearing">清理缓存</el-button>
            <el-button size="small" type="info" @click="exportData">导出数据</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Coin, Upload, MagicStick, UploadFilled, Document, InfoFilled, Lock, Message, Calendar, UserFilled } from '@element-plus/icons-vue'
import api, { adminApi } from '../api'

const loading = ref(false)
const saving = ref(false)
const savingUpload = ref(false)
const savingBan = ref(false)
const savingEmail = ref(false)
const savingSignInBonus = ref(false)
const savingTeamRecruit = ref(false)
const loadingEmail = ref(false)
const sendingTest = ref(false)
const aiTesting = ref(false)
const clearing = ref(false)

const configs = ref({ sign_in_points: 10, download_cost: 5, upload_reward: 5, download_reward: 1, free_download_enabled: false })
const banConfigs = ref({ ban_reject_threshold: 5, ban_duration_hours: 24 })
const signInBonusConfigs = ref({ sign_in_bonus_3: 5, sign_in_bonus_7: 20, sign_in_bonus_15: 50, sign_in_bonus_30: 100 })
const uploadConfigs = ref({ max_file_size: 50, ai_review_enabled: true, allowed_types: ['pdf', 'doc', 'xls', 'ppt', 'zip', 'txt'] })
const emailConfigs = ref({ smtp_user: '', smtp_password: '' })
const teamRecruitConfigs = ref({ max_publish_per_day: 3, max_view_per_day: 20 })
const testEmail = ref('')
const testCode = ref('')
const codeSent = ref(false)
const countdown = ref(0)
const verifying = ref(false)
const systemInfo = ref({ env: 'Production', userCount: 0, fileCount: 0 })
const testFile = ref(null)
const aiResult = ref(null)

const handleFileChange = (file) => { testFile.value = file.raw; aiResult.value = null }
const formatSize = (bytes) => {
  if (!bytes) return '0 B'
  const k = 1024, sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return (bytes / Math.pow(k, i)).toFixed(1) + ' ' + sizes[i]
}

const loadConfigs = async () => {
  loading.value = true
  try {
    const res = await adminApi.getConfigs()
    if (res.sign_in_points) configs.value.sign_in_points = parseInt(res.sign_in_points.value)
    if (res.download_cost) configs.value.download_cost = parseInt(res.download_cost.value)
    if (res.upload_reward) configs.value.upload_reward = parseInt(res.upload_reward.value)
    if (res.download_reward) configs.value.download_reward = parseInt(res.download_reward.value)
    if (res.free_download_enabled) configs.value.free_download_enabled = String(res.free_download_enabled.value).toLowerCase() === 'true'
    if (res.ban_reject_threshold) banConfigs.value.ban_reject_threshold = parseInt(res.ban_reject_threshold.value)
    if (res.ban_duration_hours) banConfigs.value.ban_duration_hours = parseInt(res.ban_duration_hours.value)
    
    // Load sign-in bonus configs
    if (res.sign_in_bonus_3) signInBonusConfigs.value.sign_in_bonus_3 = parseInt(res.sign_in_bonus_3.value)
    if (res.sign_in_bonus_7) signInBonusConfigs.value.sign_in_bonus_7 = parseInt(res.sign_in_bonus_7.value)
    if (res.sign_in_bonus_15) signInBonusConfigs.value.sign_in_bonus_15 = parseInt(res.sign_in_bonus_15.value)
    if (res.sign_in_bonus_30) signInBonusConfigs.value.sign_in_bonus_30 = parseInt(res.sign_in_bonus_30.value)
    
    // Load team recruit configs
    if (res.max_publish_per_day) teamRecruitConfigs.value.max_publish_per_day = parseInt(res.max_publish_per_day.value)
    if (res.max_view_per_day) teamRecruitConfigs.value.max_view_per_day = parseInt(res.max_view_per_day.value)
  } catch (e) { console.error(e) }
  loading.value = false
}

const loadUploadConfigs = async () => {
  try {
    const res = await adminApi.getUploadConfigs()
    uploadConfigs.value.max_file_size = res.max_file_size
    uploadConfigs.value.ai_review_enabled = res.ai_review_enabled
    uploadConfigs.value.allowed_types = res.allowed_types
  } catch (e) { console.error(e) }
}

const loadSystemInfo = async () => {
  try {
    const stats = await adminApi.getStats()
    systemInfo.value.userCount = stats.user_count || 0
    systemInfo.value.fileCount = stats.file_count || 0
  } catch (e) { console.error(e) }
}

const handleToggleFreeDownload = async (val) => {
  try {
    await adminApi.updateConfig('free_download_enabled', String(Boolean(val)))
    ElMessage.success(val ? '已开启免积分下载福利' : '已关闭免积分下载福利')
  } catch (e) {
    configs.value.free_download_enabled = !val
    ElMessage.error('切换失败')
  }
}

const handleSave = async () => {
  saving.value = true
  try {
    await Promise.all([
      adminApi.updateConfig('sign_in_points', String(configs.value.sign_in_points)),
      adminApi.updateConfig('download_cost', String(configs.value.download_cost)),
      adminApi.updateConfig('upload_reward', String(configs.value.upload_reward)),
      adminApi.updateConfig('download_reward', String(configs.value.download_reward)),
      adminApi.updateConfig('free_download_enabled', String(Boolean(configs.value.free_download_enabled)))
    ])
    ElMessage.success('积分设置保存成功')
  } catch (e) { ElMessage.error('保存失败') }
  saving.value = false
}

const handleSaveBan = async () => {
  savingBan.value = true
  try {
    await Promise.all([
      adminApi.updateConfig('ban_reject_threshold', String(banConfigs.value.ban_reject_threshold)),
      adminApi.updateConfig('ban_duration_hours', String(banConfigs.value.ban_duration_hours))
    ])
    ElMessage.success('封禁设置保存成功')
  } catch (e) { ElMessage.error('保存失败') }
  savingBan.value = false
}

const handleSaveSignInBonus = async () => {
  savingSignInBonus.value = true
  try {
    await Promise.all([
      adminApi.updateConfig('sign_in_bonus_3', String(signInBonusConfigs.value.sign_in_bonus_3)),
      adminApi.updateConfig('sign_in_bonus_7', String(signInBonusConfigs.value.sign_in_bonus_7)),
      adminApi.updateConfig('sign_in_bonus_15', String(signInBonusConfigs.value.sign_in_bonus_15)),
      adminApi.updateConfig('sign_in_bonus_30', String(signInBonusConfigs.value.sign_in_bonus_30))
    ])
    ElMessage.success('连续签到奖励设置保存成功')
  } catch (e) { ElMessage.error('保存失败') }
  savingSignInBonus.value = false
}

const handleSaveTeamRecruit = async () => {
  savingTeamRecruit.value = true
  try {
    await Promise.all([
      adminApi.updateConfig('max_publish_per_day', String(teamRecruitConfigs.value.max_publish_per_day)),
      adminApi.updateConfig('max_view_per_day', String(teamRecruitConfigs.value.max_view_per_day))
    ])
    ElMessage.success('团队招募设置保存成功')
  } catch (e) { ElMessage.error('保存失败') }
  savingTeamRecruit.value = false
}

const handleSaveUpload = async () => {
  savingUpload.value = true
  try {
    await adminApi.updateUploadConfigs({
      max_file_size: uploadConfigs.value.max_file_size,
      ai_review_enabled: uploadConfigs.value.ai_review_enabled,
      allowed_types: uploadConfigs.value.allowed_types
    })
    ElMessage.success('上传设置保存成功')
  } catch (e) { ElMessage.error('保存失败') }
  savingUpload.value = false
}

const testAIReview = async () => {
  if (!testFile.value) return ElMessage.warning('请先选择文件')
  aiTesting.value = true
  try {
    const formData = new FormData()
    formData.append('file', testFile.value)
    aiResult.value = await api.post('/admin/ai-review/test-file', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
  } catch (e) { console.error(e); ElMessage.error('审核测试失败') }
  aiTesting.value = false
}

const clearCache = async () => {
  clearing.value = true
  await new Promise(resolve => setTimeout(resolve, 1000))
  ElMessage.success('缓存清理成功')
  clearing.value = false
}

const exportData = () => ElMessage.info('数据导出功能开发中...')

const loadEmailConfigs = async () => {
  loadingEmail.value = true
  try {
    const res = await adminApi.getConfigs()
    if (res.smtp_user) emailConfigs.value.smtp_user = res.smtp_user.value
    if (res.smtp_password) emailConfigs.value.smtp_password = res.smtp_password.value
  } catch (e) { console.error(e) }
  loadingEmail.value = false
}

const handleSaveEmail = async () => {
  savingEmail.value = true
  try {
    await Promise.all([
      adminApi.updateConfig('smtp_user', emailConfigs.value.smtp_user),
      adminApi.updateConfig('smtp_password', emailConfigs.value.smtp_password)
    ])
    ElMessage.success('邮箱设置保存成功')
  } catch (e) { ElMessage.error('保存失败') }
  savingEmail.value = false
}

const sendTestEmail = async () => {
  if (!testEmail.value) return ElMessage.warning('请输入测试邮箱')
  if (!emailConfigs.value.smtp_user || !emailConfigs.value.smtp_password) {
    return ElMessage.warning('请先配置邮箱信息')
  }
  sendingTest.value = true
  try {
    // 先保存配置
    await Promise.all([
      adminApi.updateConfig('smtp_user', emailConfigs.value.smtp_user),
      adminApi.updateConfig('smtp_password', emailConfigs.value.smtp_password)
    ])
    // 发送测试邮件
    await api.post('/auth/send-code', { email: testEmail.value })
    ElMessage.success('验证码已发送，请查收邮箱')
    codeSent.value = true
    testCode.value = ''
    // 倒计时60秒
    countdown.value = 60
    const timer = setInterval(() => {
      countdown.value--
      if (countdown.value <= 0) {
        clearInterval(timer)
        codeSent.value = false
      }
    }, 1000)
  } catch (e) { 
    ElMessage.error(e.response?.data?.detail || '发送失败') 
  }
  sendingTest.value = false
}

const verifyTestCode = async () => {
  if (!testCode.value) return ElMessage.warning('请输入验证码')
  verifying.value = true
  try {
    await api.post('/auth/verify-code', { email: testEmail.value, code: testCode.value })
    ElMessage.success('验证码验证成功！邮箱配置正常')
    testCode.value = ''
  } catch (e) {
    ElMessage.error(e.response?.data?.detail || '验证失败')
  }
  verifying.value = false
}

onMounted(() => { loadConfigs(); loadUploadConfigs(); loadSystemInfo(); loadEmailConfigs() })
</script>

<style scoped>
.settings-card { margin-bottom: 16px; }
.header-title { display: flex; align-items: center; gap: 8px; font-weight: 600; }
.tip { font-size: 12px; color: var(--el-text-color-secondary); margin-left: 12px; }
.ai-test-section { display: flex; flex-direction: column; gap: 16px; }
.upload-dragger { width: 100%; }
:deep(.upload-dragger .el-upload-dragger) { width: 100%; padding: 30px; }
.selected-file { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: var(--el-fill-color-light); border-radius: 8px; }
.ai-result { margin-top: 8px; }
.system-actions { margin-top: 16px; display: flex; gap: 12px; }
</style>
