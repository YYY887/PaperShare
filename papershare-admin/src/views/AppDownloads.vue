<template>
  <div class="page">
    <div class="page-header">
      <h2>软件下载管理</h2>
      <el-button type="primary" @click="handleAdd">
        <el-icon><Plus /></el-icon>
        添加应用
      </el-button>
    </div>

    <el-table :data="apps" v-loading="loading" stripe border style="width: 100%">
      <el-table-column label="应用" min-width="220">
        <template #default="{ row }">
          <div style="display: flex; align-items: center; gap: 10px;">
            <img v-if="row.icon_url" :src="row.icon_url" style="width: 40px; height: 40px; border-radius: 10px; object-fit: cover;" />
            <el-avatar v-else :size="40" shape="square">{{ row.name?.charAt(0) }}</el-avatar>
            <div>
              <div style="font-weight: 500;">{{ row.name }}</div>
              <div style="font-size: 12px; color: #999; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ row.description }}</div>
            </div>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="平台" width="100">
        <template #default="{ row }">
          <el-tag :type="row.platform === 'ios' ? '' : 'success'" size="small">
            {{ row.platform === 'ios' ? 'iOS' : 'Android' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="version" label="版本" width="100" />
      <el-table-column prop="download_count" label="下载次数" width="100" />
      <el-table-column label="截图" width="80">
        <template #default="{ row }">
          <span>{{ row.screenshots?.length || 0 }} 张</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="80">
        <template #default="{ row }">
          <el-tag :type="row.is_active ? 'success' : 'info'" size="small">
            {{ row.is_active ? '上架' : '下架' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" link size="small" @click="handleEdit(row)">编辑</el-button>
          <el-popconfirm title="确定删除该应用？" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button type="danger" link size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 表单弹窗 -->
    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑应用' : '添加应用'" width="560px" destroy-on-close>
      <el-form :model="form" label-width="90px">
        <el-form-item label="应用名称" required>
          <el-input v-model="form.name" placeholder="如：PaperShare" maxlength="100" />
        </el-form-item>
        <el-form-item label="平台" required>
          <el-radio-group v-model="form.platform">
            <el-radio value="android">Android</el-radio>
            <el-radio value="ios">iOS</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="版本号">
          <el-input v-model="form.version" placeholder="1.0.0" />
        </el-form-item>
        <el-form-item label="下载链接" required>
          <el-input v-model="form.download_url" placeholder="https://..." />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="3" placeholder="应用简介" />
        </el-form-item>
        <el-form-item label="应用图标">
          <el-upload
            :auto-upload="false"
            :limit="1"
            accept="image/*"
            :on-change="onIconChange"
            :file-list="iconFileList"
            list-type="picture"
          >
            <el-button size="small">选择图标</el-button>
          </el-upload>
        </el-form-item>
        <el-form-item label="截图">
          <el-upload
            :auto-upload="false"
            multiple
            accept="image/*"
            :on-change="onScreenshotChange"
            :file-list="screenshotFileList"
            list-type="picture-card"
          >
            <el-icon><Plus /></el-icon>
          </el-upload>
          <div v-if="editingId && existingScreenshots.length" style="margin-top: 8px;">
            <p style="font-size: 12px; color: #999; margin-bottom: 4px;">已有截图：</p>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <img v-for="(url, i) in existingScreenshots" :key="i" :src="url"
                style="height: 60px; border-radius: 4px; object-fit: cover;" />
            </div>
          </div>
        </el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="form.is_active" active-text="上架" inactive-text="下架" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import api from '../api/index.js'

const apps = ref([])
const loading = ref(false)
const dialogVisible = ref(false)
const submitting = ref(false)
const editingId = ref(null)
const existingScreenshots = ref([])

const form = ref({
  name: '',
  platform: 'android',
  version: '',
  download_url: '',
  description: '',
  is_active: true,
})

const iconFileList = ref([])
const screenshotFileList = ref([])
let iconRawFile = null
let screenshotRawFiles = []

onMounted(() => { fetchApps() })

async function fetchApps() {
  loading.value = true
  try {
    const data = await api.get('/app-downloads/')
    apps.value = Array.isArray(data) ? data : (data?.data || [])
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

function handleAdd() {
  editingId.value = null
  form.value = { name: '', platform: 'android', version: '', download_url: '', description: '', is_active: true }
  iconFileList.value = []
  screenshotFileList.value = []
  iconRawFile = null
  screenshotRawFiles = []
  existingScreenshots.value = []
  dialogVisible.value = true
}

function handleEdit(row) {
  editingId.value = row.id
  form.value = {
    name: row.name,
    platform: row.platform,
    version: row.version,
    download_url: row.download_url,
    description: row.description,
    is_active: row.is_active,
  }
  iconFileList.value = []
  screenshotFileList.value = []
  iconRawFile = null
  screenshotRawFiles = []
  existingScreenshots.value = row.screenshots || []
  dialogVisible.value = true
}

function onIconChange(file) {
  iconRawFile = file.raw
}

function onScreenshotChange(file, fileList) {
  screenshotRawFiles = fileList.map(f => f.raw)
}

async function handleSubmit() {
  if (!form.value.name || !form.value.download_url) {
    ElMessage.warning('请填写应用名称和下载链接')
    return
  }
  submitting.value = true
  try {
    const fd = new FormData()
    fd.append('name', form.value.name)
    fd.append('platform', form.value.platform)
    fd.append('version', form.value.version || '')
    fd.append('download_url', form.value.download_url || '')
    fd.append('description', form.value.description || '')
    fd.append('is_active', String(form.value.is_active))
    fd.append('sort_order', '0')
    if (iconRawFile) fd.append('icon', iconRawFile)
    if (screenshotRawFiles.length) {
      screenshotRawFiles.forEach(f => fd.append('screenshots', f))
    }

    if (editingId.value) {
      await api.put(`/app-downloads/${editingId.value}`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
      ElMessage.success('更新成功')
    } else {
      await api.post('/app-downloads/', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
      ElMessage.success('添加成功')
    }
    dialogVisible.value = false
    fetchApps()
  } catch (e) {
    // 拦截器已经显示了错误，这里不重复
    console.error('submit error', e)
  } finally {
    submitting.value = false
  }
}

async function handleDelete(id) {
  try {
    await api.delete(`/app-downloads/${id}`)
    ElMessage.success('已删除')
    fetchApps()
  } catch (e) {
    ElMessage.error('删除失败')
  }
}
</script>

<style scoped>
.page {
  padding: 20px;
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}
.page-header h2 {
  margin: 0;
  font-size: 20px;
}
</style>
