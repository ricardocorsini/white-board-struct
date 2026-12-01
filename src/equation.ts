export const equationMaxLength = 2000;
export type EquationSource = { source: string; size: number; color: string };
export type EquationRender = { svg: string; width: number; height: number; url: string };
let engine: Promise<typeof import('./equation-engine.ts')> | undefined;
export async function renderEquation(value: EquationSource): Promise<EquationRender> {
  engine ??= import('./equation-engine.ts');
  return (await engine).renderMath(value);
}
