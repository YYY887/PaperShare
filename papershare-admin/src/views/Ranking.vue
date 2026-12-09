<template>
  <div class="ranking-page">
    <el-card class="page-card">
      <template #header>
        <div class="card-header">
          <span class="title">分享排行榜</span>
          <el-button type="primary" :icon="Refresh" @click="loadRanking" :loading="loading">刷新</el-button>
        </div>
      </template>
      
      <!-- 前三名展示 -->
      <div class="top-three" v-if="rankList.length >= 3">
        <div class="top-item second">
          <div class="rank-badge silver">2</div>
          <el-avatar :size="80" :src="rankList[1]?.avatar || defaultAvatar" />
          <div class="info">
            <span class="name">{{ rankList[1]?.username }}</span>
            <span class="count">{{ rankList[1]?.share_count }} 份资料</span>
          </div>
        </div>
        <div class="top-item first">
          <div class="crown">👑</div>
          <div class="rank-badge gold">1</div>
          <el-avatar :size="100" :src="rankList[0]?.avatar || defaultAvatar" />
          <div class="info">
            <span class="name">{{ rankList[0]?.username }}</span>
            <span class="count">{{ rankList[0]?.share_count }} 份资料</span>
          </div>
        </div>
        <div class="top-item third">
          <div class="rank-badge bronze">3</div>
          <el-avatar :size="80" :src="rankList[2]?.avatar || defaultAvatar" />
          <div class="info">
            <span class="name">{{ rankList[2]?.username }}</span>
            <span class="count">{{ rankList[2]?.share_count }} 份资料</span>
          </div>
        </div>
      </div>
      
      <!-- 排行列表 -->
      <el-table :data="rankList.slice(3)" v-loading="loading" stripe>
        <el-table-column label="排名" width="80" align="center">
          <template #default="{ $index }">
            <span class="rank-num">{{ $index + 4 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="用户" min-width="200">
          <template #default="{ row }">
            <div class="user-cell">
              <el-avatar :size="40" :src="row.avatar || defaultAvatar" />
              <span class="username">{{ row.username }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="share_count" label="分享数量" width="120" align="center">
          <template #default="{ row }">
            <el-tag type="warning">{{ row.share_count }} 份</el-tag>
          </template>
        </el-table-column>
      </el-table>
      
      <el-empty v-if="!loading && rankList.length === 0" description="暂无排行数据" />
    </el-card>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { adminApi } from '../api'
import logoImg from '../assets/logo.png'

const loading = ref(false)
const rankList = ref([])
const defaultAvatar = logoImg

const loadRanking = async () => {
  loading.value = true
  try {
    rankList.value = await adminApi.getRanking(50)
  } catch (e) {
    console.error(e)
  }
  loading.value = false
}

onMounted(loadRanking)
</script>

<style scoped>
.ranking-page { max-width: 900px; margin: 0 auto; }
.card-header { display: flex; justify-content: space-between; align-items: center; }
.card-header .title { font-size: 18px; font-weight: 600; }
.top-three { display: flex; justify-content: center; align-items: flex-end; padding: 40px 20px; background: var(--el-fill-color); border-radius: 12px; margin-bottom: 24px; }
.top-item { display: flex; flex-direction: column; align-items: center; position: relative; }
.top-item.first { margin: 0 40px; }
.crown { font-size: 32px; margin-bottom: 8px; animation: bounce 2s infinite; }
@keyframes bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
.rank-badge { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; color: #fff; margin-bottom: 12px; font-size: 14px; }
.rank-badge.gold { background: linear-gradient(135deg, #fbbf24, #f59e0b); box-shadow: 0 4px 12px rgba(251, 191, 36, 0.4); }
.rank-badge.silver { background: linear-gradient(135deg, #9ca3af, #6b7280); }
.rank-badge.bronze { background: linear-gradient(135deg, #d97706, #b45309); }
.top-item .info { margin-top: 12px; text-align: center; }
.top-item .name { display: block; font-weight: 600; color: var(--el-text-color-primary); margin-bottom: 4px; }
.top-item .count { font-size: 13px; color: #f59e0b; background: rgba(251, 191, 36, 0.15); padding: 4px 12px; border-radius: 12px; }
.rank-num { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; background: var(--el-fill-color); border-radius: 50%; font-weight: 600; color: var(--el-text-color-secondary); }
.user-cell { display: flex; align-items: center; gap: 12px; }
.username { font-weight: 500; }
</style>
