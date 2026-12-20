import { useEffect, useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { pageNumber } from "../utils/navigation";

export function useList(defaultSize = 10) {
  const [params, setParams] = useSearchParams();
  const page = pageNumber(params.get("page"));
  const size = Number(params.get("limit"));
  const limit = [5,10,20,25,50,100].includes(size) ? size : defaultSize;
  const change = useCallback((values, replace = false) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      if (!("page" in values)) next.delete("page");
      for (const [key,value] of Object.entries(values)) {
        if (!value || (key === "page" && value === 1)) next.delete(key);
        else next.set(key, value);
      }
      return next;
    }, { replace });
  }, [setParams]);
  return { params, page, limit, change, setPage: value => change({ page: value }),
    setLimit: value => change({ limit: value }) };
}

export function useResource(load, deps, { keepOnRefresh = false } = {}) {
  const [revision, setRevision] = useState(0);
  const scope = JSON.stringify(deps);
  const reqKey = JSON.stringify([revision, ...deps]);
  const [result, setResult] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const finish = (value) => {
      if (!controller.signal.aborted) setResult({ _reqKey: reqKey, _scope: scope, ...value });
    };
    Promise.resolve()
      .then(() => load(controller.signal))
      .then((data) => finish({ data }), (error) => finish({ error }));
    return () => controller.abort();
  }, [reqKey]);
  const active =
    reqKey === result._reqKey
      ? { data: result.data, error: result.error }
      : keepOnRefresh && result._scope === scope && result.data
      ? { data: result.data, refreshing: true }
      : { loading: true };
  return { ...active, retry: () => setRevision((v) => v + 1) };
}
