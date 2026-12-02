/**
 * Runs `validateReport` against the live report, debounced 300 ms after the last
 * change, and returns the latest problems. It subscribes to the store directly (not
 * through a selector) so the host component re-renders only when the debounce
 * settles, not on every drag tick. Lives in `Designer` so the tab badge counts
 * even while the Check tab is closed.
 */
import { useEffect, useState } from "react";
import { useDesignerStoreApi } from "../../store";
import { useHost } from "../../host";
import { validateReport, type Problem } from "../../../utils/validateReport";

const DEBOUNCE_MS = 300;

export function useProblems(): Problem[] {
  const api = useDesignerStoreApi();
  const host = useHost();
  const parameterNames = host.embedded ? host.parameterNames : undefined;
  const [problems, setProblems] = useState<Problem[]>([]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      timer = undefined;
      setProblems(validateReport(api.getState().report, { parameterNames }));
    };
    run();
    let last = api.getState().report;
    const unsubscribe = api.subscribe((state) => {
      if (state.report === last) return;
      last = state.report;
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, DEBOUNCE_MS);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [api, parameterNames]);

  return problems;
}
