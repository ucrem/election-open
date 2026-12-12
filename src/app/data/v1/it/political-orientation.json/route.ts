import { politicalMacroareas } from "@/lib/political-macroareas";
import {
  currentPoliticalMacroareas,
  orientationRegister,
  politicalSubjects,
} from "@/lib/political-orientation-register";

export const dynamic = "force-static";

export function GET() {
  return Response.json({
    ...orientationRegister,
    subjects: politicalSubjects,
    macroareas: politicalMacroareas,
    current: currentPoliticalMacroareas,
  });
}
