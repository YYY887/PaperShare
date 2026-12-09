<template>
  <router-view />
</template>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }

/* 全局表格样式 - 更小更精致 */
.el-table {
  font-size: 13px;
  --el-table-border-color: var(--el-border-color-lighter);
}

.el-table th.el-table__cell {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light) !important;
  padding: 8px 0;
  height: 40px;
}

.el-table td.el-table__cell {
  padding: 6px 0;
  height: 44px;
}

.el-table--small th.el-table__cell,
.el-table--small td.el-table__cell {
  padding: 4px 0;
}

.el-table .el-button--small {
  font-size: 12px;
  padding: 4px 8px;
}

.el-table .el-tag {
  font-size: 11px;
  padding: 0 6px;
  height: 20px;
  line-height: 18px;
}

/* 全局卡片样式 */
.el-card {
  border-radius: 8px;
  border: 1px solid var(--el-border-color-light);
}

.el-card__header {
  padding: 12px 16px;
  font-size: 14px;
  font-weight: 600;
}

.el-card__body {
  padding: 16px;
}

/* 全局分页样式 */
.el-pagination {
  font-size: 13px;
}

.el-pagination .el-pager li {
  min-width: 28px;
  height: 28px;
  line-height: 28px;
  font-size: 12px;
}

/* 全局对话框样式 */
.el-dialog {
  border-radius: 10px;
}

.el-dialog__header {
  padding: 14px 16px;
  font-size: 15px;
}

.el-dialog__body {
  padding: 16px;
}

/* 全局表单样式 */
.el-form-item__label {
  font-size: 13px;
}

.el-input__inner,
.el-textarea__inner {
  font-size: 13px;
}

/* View Transition 主题切换动画 */
::view-transition-old(root),
::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}

/* 默认：新视图在上层（日转夜） */
::view-transition-old(root) {
  z-index: 1;
}

::view-transition-new(root) {
  z-index: 9999;
}

/* 夜转日：旧视图在上层 */
.theme-transition-reverse::view-transition-old(root) {
  z-index: 9999;
}

.theme-transition-reverse::view-transition-new(root) {
  z-index: 1;
}

/* 确保 ElMessage 显示在最上层 */
.el-message {
  z-index: 99999 !important;
}
</style>
