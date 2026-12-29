/** The journeys of a signed-in person (kitchen.ts), with the stand-in keeping rows in memory. */
import { kitchenJourneys } from './kitchen.ts'
import { standIn } from './supabase.ts'

kitchenJourneys('', () => standIn())
