import { twMerge } from "tailwind-merge";

/** Joins class names; when two Tailwind classes conflict, the later one wins. */
export const cn = (...classes: Array<string | false | null | undefined>) => twMerge(classes.filter(Boolean).join(" "));
