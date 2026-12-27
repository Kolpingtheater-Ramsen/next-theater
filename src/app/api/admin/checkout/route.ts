import { handleAdmission } from '@/lib/admission-http'

export function POST(request: Request) { return handleAdmission(request, false) }
