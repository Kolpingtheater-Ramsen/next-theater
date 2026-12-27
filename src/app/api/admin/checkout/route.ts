import { handleAdmission } from '@/lib/admission-http'

export const runtime = 'edge'
export function POST(request: Request) { return handleAdmission(request, false) }
