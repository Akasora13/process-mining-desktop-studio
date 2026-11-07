import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  X,
  ExternalLink,
} from 'lucide-react';
import type { ConformanceRule, RuleConflictWarning } from '../../types/conformance';
import { CONFLICT_CATEGORIES, validateRules } from '../../utils/ruleValidator';

export interface ConflictWarningBannerProps {
  warnings?: RuleConflictWarning[];
  rules?: ConformanceRule[];
  onDismiss?: () => void;
  onSelectRule?: (ruleId: string) => void;
  onToggleRule?: (ruleId: string) => void;
  theme?: 'dark' | 'light';
}

export const ConflictWarningBanner: React.FC<ConflictWarningBannerProps> = ({
  warnings: propWarnings,
  rules,
  onDismiss,
  onSelectRule,
  onToggleRule,
  theme = 'light',
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);

  const activeWarnings = useMemo(() => {
    if (propWarnings) return propWarnings;
    if (rules) return validateRules(rules);
    return [];
  }, [propWarnings, rules]);

  if (activeWarnings.length === 0 || isDismissed) {
    return null;
  }

  const isDark = theme === 'dark';
  const hasCritical = activeWarnings.some((w) => w.severity === 'critical');

  const handleDismiss = () => {
    setIsDismissed(true);
    onDismiss?.();
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      className={`rounded-xl border transition-all duration-200 mb-6 shadow-sm overflow-hidden ${
        hasCritical
          ? isDark
            ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
            : 'bg-amber-50/90 border-amber-300 text-amber-900'
          : isDark
          ? 'bg-amber-950/20 border-amber-600/30 text-amber-200'
          : 'bg-amber-50/80 border-amber-200 text-amber-800'
      }`}
    >
      {/* Top Banner Header */}
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`p-1.5 rounded-lg flex-shrink-0 ${
              isDark ? 'bg-amber-500/20 text-amber-400' : 'bg-amber-500/15 text-amber-600'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>

          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="text-xs md:text-sm font-bold tracking-tight">
              {activeWarnings.length === 1
                ? 'Rule Contradiction Detected'
                : `${activeWarnings.length} Rule Contradictions Detected`}
            </span>

            <span
              className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                isDark
                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  : 'bg-amber-100 text-amber-800 border-amber-300'
              }`}
            >
              Non-Blocking Advisory
            </span>

            <span className="text-[11px] opacity-75 hidden sm:inline">
              Audit calculations proceed unhindered across all enabled rules.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              isDark
                ? 'text-amber-400 hover:text-white hover:bg-amber-900/40'
                : 'text-amber-700 hover:text-amber-950 hover:bg-amber-200/50'
            }`}
            aria-label={isCollapsed ? 'Expand conflict details' : 'Collapse conflict details'}
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              isDark
                ? 'text-amber-400 hover:text-white hover:bg-amber-900/40'
                : 'text-amber-700 hover:text-amber-950 hover:bg-amber-200/50'
            }`}
            aria-label="Dismiss conflict warning banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expanded Conflict List */}
      {!isCollapsed && (
        <div
          className={`px-4 pb-4 pt-1 space-y-2.5 border-t ${
            isDark ? 'border-amber-500/20' : 'border-amber-200/80'
          }`}
        >
          <p className="text-xs leading-relaxed opacity-90">
            The active SOP rule set contains mutually contradictory or redundant constraints.
            While the engine safely evaluates traces against all assertions, contradictory rules will
            inevitably fail simultaneously and distort Global Fitness scores.
          </p>

          <div className="space-y-2 mt-2">
            {activeWarnings.map((w, idx) => {
              const meta = CONFLICT_CATEGORIES[w.type] || {
                label: 'Rule Conflict',
                defaultSeverity: 'warning',
              };

              return (
                <div
                  key={`${w.type}-${idx}`}
                  className={`p-3 rounded-lg border text-xs flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    isDark
                      ? 'bg-slate-900/80 border-slate-800 text-slate-200'
                      : 'bg-white border-amber-200/70 text-slate-800'
                  }`}
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${
                          w.severity === 'critical'
                            ? isDark
                              ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                            : isDark
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {meta.label}
                      </span>

                      {w.ruleNameA && (
                        <span
                          onClick={() => w.ruleIdA && onSelectRule?.(w.ruleIdA)}
                          className={`font-semibold underline underline-offset-2 cursor-pointer hover:opacity-80 ${
                            isDark ? 'text-sky-300' : 'text-blue-700'
                          }`}
                        >
                          "{w.ruleNameA}"
                        </span>
                      )}

                      {w.ruleNameB && (
                        <>
                          <span className="opacity-60">vs</span>
                          <span
                            onClick={() => w.ruleIdB && onSelectRule?.(w.ruleIdB)}
                            className={`font-semibold underline underline-offset-2 cursor-pointer hover:opacity-80 ${
                              isDark ? 'text-sky-300' : 'text-blue-700'
                            }`}
                          >
                            "{w.ruleNameB}"
                          </span>
                        </>
                      )}
                    </div>

                    <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {w.message}
                    </p>
                  </div>

                  {/* Action Controls */}
                  <div className="flex items-center gap-2 flex-shrink-0 self-end md:self-center">
                    {w.ruleIdA && onSelectRule && (
                      <button
                        type="button"
                        onClick={() => onSelectRule(w.ruleIdA!)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border flex items-center gap-1 transition-colors cursor-pointer ${
                          isDark
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                        }`}
                      >
                        Inspect
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </button>
                    )}

                    {w.ruleIdB && onToggleRule && (
                      <button
                        type="button"
                        onClick={() => onToggleRule(w.ruleIdB!)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                          isDark
                            ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : 'bg-amber-100/70 hover:bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        Disable Rule
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default ConflictWarningBanner;
