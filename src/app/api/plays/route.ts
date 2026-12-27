import { getCloudflareContext } from '@opennextjs/cloudflare'
import { getAllPlaysWithAvailability } from '@/lib/db'
import { ticketJson } from '@/lib/ticket-http'
export async function GET() {
  try { return ticketJson({success:true,plays:await getAllPlaysWithAvailability(getCloudflareContext().env.DB)}) }
  catch { return ticketJson({success:false,error:'Die Vorstellungen konnten gerade nicht geladen werden.'},503) }
}
