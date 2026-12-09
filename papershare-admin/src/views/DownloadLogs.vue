<template>
  <div class="download-logs">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>下载排行</span>
          <el-button type="primary" size="small" @click="loadRanking" :loading="loading">
            <el-icon><Refresh /></el-icon> 刷新
          </el-button>
        </div>
      </template>
      
      <el-table :data="ranking" v-loading="loading" stripe>
        <el-table-column label="排名" width="70" align="center">
          <template #default="{ $index }">
            <el-tag v-if="$index === 0" type="danger" effect="dark">1</el-tag>
            <el-tag v-else-if="$index === 1" type="warning" effect="dark">2</el-tag>
            <el-tag v-else-if="$index === 2" type="success" effect="dark">3</el-tag>
            <span v-else>{{ $index + 1 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="用户" min-width="180">
          <template #default="{ row }">
            <div class="user-info">
              <el-avatar :size="32" :src="row.avatar || ''" />
              <span>{{ row.username }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="下载次数" prop="download_count" width="120" align="center">
          <template #default="{ row }">
            <el-tag type="info">{{ row.download_count }} 次</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button type="primary" size="small" link @click="showUserDownloads(row)">
              <el-icon><View /></el-icon> 查看详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 用户下载详情弹窗 -->
    <el-dialog v-model="dialogVisible" :title="`${currentUser?.username} 的下载记录`" width="750px">
      <el-table :data="userDownloads" v-loading="detailLoading" max-height="400" stripe>
        <el-table-column label="文件名" prop="file_name" min-width="180" show-overflow-tooltip />
        <el-table-column label="文件类型" prop="file_type" width="100">
          <template #default="{ row }">
            <el-tag size="small">{{ getFileTypeLabel(row.file_type) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="消耗积分" prop="points_cost" width="90" align="center">
          <template #default="{ row }">
            <span class="points">-{{ row.points_cost }}</span>
          </template>
        </el-table-column>
        <el-table-column label="下载时间" prop="created_at" width="160">
          <template #default="{ row }">
            {{ formatTime(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="100" align="center" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" link @click="downloadFile(row)">
              <el-icon><Download /></el-icon> 下载
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="dialog-footer" v-if="userDownloads.length > 0">
        <el-text type="info">共 {{ userDownloads.length }} 条下载记录</el-text>
      </div>
      <el-empty v-if="!detailLoading && userDownloads.length === 0" description="暂无下载记录" />
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, View, Download } from '@element-plus/icons-vue'
import { adminApi } from '../api'

const loading = ref(false)
const detailLoading = ref(false)
const ranking = ref([])
const dialogVisible = ref(false)
const currentUser = ref(null)
const userDownloads = ref([])

const loadRanking = async () => {
  loading.value = true
  try {
    ranking.value = await adminApi.getDownloadRanking(50)
  } catch (e) { console.error(e) }
  loading.value = false
}

const showUserDownloads = async (user) => {
  currentUser.value = user
  dialogVisible.value = true
  detailLoading.value = true
  try {
    const res = await adminApi.getUserDownloads(user.user_id)
    userDownloads.value = res.downloads || []
  } catch (e) { 
    console.error(e)
    userDownloads.value = []
  }
  detailLoading.value = false
}

const downloadFile = (row) => {
  if (row.file_url) {
    window.open(row.file_url, '_blank')
  } else {
    ElMessage.warning('文件链接不可用')
  }
}

const getFileTypeLabel = (type) => {
  if (!type) return '未知'
  if (type.includes('pdf')) return 'PDF'
  if (type.includes('word') || type.includes('doc')) return 'Word'
  if (type.includes('excel') || type.includes('sheet')) return 'Excel'
  if (type.includes('powerpoint') || type.includes('presentation')) return 'PPT'
  if (type.includes('zip') || type.includes('rar')) return '压缩包'
  return type.split('/').pop()?.toUpperCase() || '文件'
}

const formatTime = (time) => {
  if (!time) return '-'
  return new Date(time).toLocaleString('zh-CN')
}

onMounted(() => loadRanking())
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.user-info {
  display: flex;
  align-items: center;
  gap: 10px;
}
.points {
  color: var(--el-color-danger);
  font-weight: 600;
}
.dialog-footer {
  margin-top: 16px;
  text-align: right;
}
</style>
