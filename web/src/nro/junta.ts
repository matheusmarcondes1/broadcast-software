/** junta as classes que valem, na ordem */
export const junta = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(' ') || undefined;
