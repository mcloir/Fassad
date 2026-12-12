export { classifyThickness, cutDepthMm, thicknessMm } from './thickness';
export type { ThicknessClass, ThicknessParams } from './thickness';
export { exampleProfile, profileSchema, thicknessParamsOf, type Profile } from './profile';
export {
  BASES,
  LIMITS,
  facadeHeightMm,
  polygonAreaMm2,
  projectSchema,
  type Base,
  type Facade,
  type Floor,
  type Opening,
  type Point,
  type Project,
  type Scenario,
  type Wire,
} from './model';
export {
  FORMAT_VERSION,
  FILE_TOO_LARGE,
  MAX_FILE_CHARS,
  checkEdit,
  checkProject,
  exportFileName,
  profileErrors,
  readProfileFile,
  readProjectFile,
  writeProfileFile,
  writeProjectFile,
  type ReadResult,
} from './project-file';
export {
  appendFloor,
  newFacade,
  newProject,
  putFacade,
  putFloor,
  removeFacade,
  removeFloor,
  renameProject,
  restackFloors,
  setProfile,
  sortedFloors,
  startOffsetMm,
  summarize,
  uniqueName,
  type ProjectSummary,
} from './project';
export { SYNTHETIC_SEED, syntheticProject } from './samples/synthetic';
