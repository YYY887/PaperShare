<template>
  <div class="categories-container">
    <el-card class="box-card">
      <template #header>
        <div class="card-header">
          <span class="title">分类管理</span>
          <div class="header-actions">
            <el-button @click="initCategories">初始化默认分类</el-button>
            <el-button type="primary" @click="showAddDialog">+ 新增分类</el-button>
          </div>
        </div>
      </template>

      <el-table :data="categories" v-loading="loading" stripe style="width: 100%">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="name" label="分类名称" min-width="200" />
        <el-table-column prop="icon" label="图标" width="120" />
        <el-table-column prop="sort_order" label="排序" width="100" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="editCategory(row)">编辑</el-button>
            <el-popconfirm title="确定删除此分类吗？" @confirm="deleteCategory(row.id)">
              <template #reference>
                <el-button link type="danger">删除</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog :title="isEdit ? '编辑分类' : '新增分类'" v-model="dialogVisible" width="500px" @close="resetForm">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="分类名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入分类名称" />
        </el-form-item>
        <el-form-item label="图标" prop="icon">
          <el-input v-model="form.icon" placeholder="请输入图标（可选）" />
        </el-form-item>
        <el-form-item label="排序" prop="sort_order">
          <el-input-number v-model="form.sort_order" :min="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { adminApi } from '../api'

const loading = ref(false)
const categories = ref([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref()
const form = ref({ name: '', icon: '', sort_order: 0 })
const editingId = ref(null)

const rules = {
  name: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { min: 1, max: 50, message: '分类名称长度在1-50之间', trigger: 'blur' }
  ]
}

const loadCategories = async () => {
  loading.value = true
  try {
    const res = await adminApi.getCategories()
    categories.value = Array.isArray(res) ? res : []
    if (categories.value.length === 0) {
      ElMessage.warning('暂无分类数据，请点击"初始化默认分类"按钮')
    }
  } catch (e) {
    ElMessage.error('加载分类失败')
    categories.value = []
  }
  loading.value = false
}

const showAddDialog = () => {
  isEdit.value = false
  editingId.value = null
  resetForm()
  dialogVisible.value = true
}

const editCategory = (row) => {
  isEdit.value = true
  editingId.value = row.id
  form.value = { name: row.name, icon: row.icon || '', sort_order: row.sort_order || 0 }
  dialogVisible.value = true
}

const resetForm = () => {
  form.value = { name: '', icon: '', sort_order: 0 }
  formRef.value?.clearValidate()
}

const submitForm = async () => {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    try {
      if (isEdit.value) {
        await adminApi.updateCategory(editingId.value, form.value)
        ElMessage.success('更新成功')
      } else {
        await adminApi.createCategory(form.value)
        ElMessage.success('新增成功')
      }
      dialogVisible.value = false
      loadCategories()
    } catch (e) {
      ElMessage.error(isEdit.value ? '更新失败' : '新增失败')
    }
  })
}

const deleteCategory = async (id) => {
  try {
    await adminApi.deleteCategory(id)
    ElMessage.success('删除成功')
    loadCategories()
  } catch (e) {
    ElMessage.error('删除失败')
  }
}

const initCategories = async () => {
  try {
    await adminApi.initCategories()
    ElMessage.success('初始化成功')
    loadCategories()
  } catch (e) {
    ElMessage.error('初始化失败')
  }
}

onMounted(loadCategories)
</script>

<style scoped>
.categories-container { padding: 20px; }
.box-card { box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.1); }
.card-header { display: flex; justify-content: space-between; align-items: center; }
.title { font-size: 18px; font-weight: 600; }
.header-actions { display: flex; gap: 10px; }
</style>
