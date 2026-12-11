import summary from "../../public/data/v1/it/municipal-projection-summary.json";
import model from "../../data/it/territorial-projection-model.json";
import type { MunicipalProjection } from "./municipal-projection-client";

if (summary.modelVersion !== model.version)
  throw new Error(
    "The territorial download was generated with a different model",
  );

export const municipalProjection: MunicipalProjection = summary;
export {
  municipalMapPath,
  municipalVotesPath,
  projectionLabel,
} from "./municipal-projection-client";
