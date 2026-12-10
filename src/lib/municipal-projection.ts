import summary from "../../public/data/v1/it/municipal-projection-summary.json";
import type { MunicipalProjection } from "./municipal-projection-client";

export const municipalProjection: MunicipalProjection = summary;
export {
  municipalMapPath,
  municipalVotesPath,
  projectionLabel,
} from "./municipal-projection-client";
