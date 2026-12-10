import api from "./api";
import type { Paginated } from "../types/api";

export interface AllPagesResult<T> {
  items: T[];
  count: number;
  complete: boolean;
}

type Filtres = Record<string, string | number | boolean | undefined>;

const MAX_PAGES_PARALLELES = 4;

export async function fetchAllPages<T>(
  url: string,
  maxPages = 50,
  params: Filtres = {},
): Promise<AllPagesResult<T>> {
  const chargerPage = async (page: number) => {
    const response = await api.get<Paginated<T>>(url, {
      params: { ...params, page },
    });
    return response.data;
  };

  const premierePage = await chargerPage(1);
  const pages: Paginated<T>[] = [premierePage];

  if (premierePage.next === null) {
    return { items: premierePage.results, count: premierePage.count, complete: true };
  }

  const pageSize = premierePage.results.length;
  const totalPages = pageSize > 0
    ? Math.min(maxPages, Math.ceil(premierePage.count / pageSize))
    : maxPages;

  let complete = false;
  for (let page = 2; page <= totalPages && !complete; page += MAX_PAGES_PARALLELES) {
    const last = Math.min(totalPages, page + MAX_PAGES_PARALLELES - 1);
    const lots: Promise<Paginated<T>>[] = [];
    for (let p = page; p <= last; p += 1) lots.push(chargerPage(p));
    const resultats = await Promise.all(lots);
    pages.push(...resultats);
    complete = resultats.some((resultat) => resultat.next === null);
  }

  return {
    items: pages.flatMap((resultat) => resultat.results),
    count: premierePage.count,
    complete: complete || pages.length >= totalPages,
  };
}
