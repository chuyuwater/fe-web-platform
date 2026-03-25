import request from './index'

export interface UploadResult {
  url?: string
  fileName?: string
  externalUrl?: string
}

export interface UploadResponse {
  status?: number
  msg?: string
  data?: UploadResult
}

/**
 * 上传文件（走 portal 网关鉴权）
 */
export function uploadFile(file: File): Promise<UploadResult | UploadResponse> {
  const formData = new FormData()
  formData.append('file', file)
  return request({
    url: '/api/portal/v1/sys/tools/upload',
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  })
}
