/**
 * 运维工单 / ITSM 首页看板：/api/iotops-itsm/master/data
 */
import request from './index'

/** 工单状态分布（饼图） */
export interface WorkOrderStatusItem {
  color: string
  name: string
  value: number
  percent: number
}

/** 工单概览指标卡片 */
export interface WorkOrderSummaryItem {
  icon: string
  iconColor?: string
  label: string
  value: string
  subText?: string
  vsLastMonth?: string
  vsLastYear?: string
}

/** 工单类型分布表格行 */
export interface WorkOrderTypeRow {
  type: string
  total: number
  completed: number
  uncompleted: number
  completionRate: string
  onTimeCompleted: number
  onTimeRate: string
  avgOvertime: string
  overtimeRate: string
}

export interface ItsmMasterData {
  workOrderStatusData?: WorkOrderStatusItem[]
  workOrderSummaries?: WorkOrderSummaryItem[]
  workOrderTypeRows?: WorkOrderTypeRow[]
  onTimeTrendData?: Array<{ date: string, onTimeCompleted: number, completed: number, onTimeRate: number }>
  uncompletedData?: Array<{ isUrgent: boolean, count: number, priority: string, percent: number }>
  uncompletedTotal?: number
  overviewIndicators?: Array<Record<string, unknown>>
}

export function getItsmMasterData() {
  return request<ItsmMasterData>({
    url: '/api/iotops-itsm/master/data',
    method: 'post',
    data: {},
  })
}
