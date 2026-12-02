import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  X,
  ArrowRight,
  ChevronsRight,
  CheckCircle2,
  Ban,
  Clock,
  AlertTriangle,
  Info,
  Check,
  Search,
  RotateCcw,
  SlidersHorizontal,
  Filter,
} from 'lucide-react';
import type { ConformanceRule, RuleType, AttributeCondition, AttributeOperator } from '../../types/conformance';
import { getRuleSource, getRuleTarget, isRuleActive } from '../../types/conformance';
import { validateRules } from '../../utils/ruleValidator';

export const UNIT_MULTIPLIERS = {
  seconds: 1,
  minutes: 60,
  hours: 3600,
  days: 86400,
} as const;

export type TimeUnit = keyof typeof UNIT_MULTIPLIERS;

export interface RuleBuilderDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveRule: (rule: ConformanceRule) => void;
  editingRule?: ConformanceRule | null;
  initialRule?: ConformanceRule | null;
  initialTemplate?: Partial<ConformanceRule> | RuleType | null;
  preselectedTemplate?: RuleType | null;
  preselectedActivity?: string | null;
  existingRules?: ConformanceRule[];
  allActivities: string[];
  availableAttributes?: string[];
  theme?: 'dark' | 'light';
  layoutMode?: 'split' | 'overlay';
  showBackdrop?: boolean;
}

/**
 * Searchable Combobox for selecting activities from dynamic dataset.
 */
interface ActivityComboboxProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  activities: string[];
  placeholder?: string;
  error?: string;
  theme?: 'dark' | 'light';
}

const ActivityCombobox: React.FC<ActivityComboboxProps> = ({
  label,
  value,
  onChange,
  activities,
  placeholder = 'Select activity...',
  error,
  theme = 'light',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const isDark = theme === 'dark';

  const filtered = useMemo(() => {
    if (!search.trim()) return activities;
    const q = search.toLowerCase();
    return activities.filter((a) => a.toLowerCase().includes(q));
  }, [activities, search]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  return (
    <div className="space-y-1.5 text-left" ref={containerRef}>
      <label className={`block text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
        {label}
      </label>
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`w-full px-3 py-2 rounded-xl text-xs border flex items-center justify-between text-left transition-colors cursor-pointer ${
            error
              ? 'border-rose-500 bg-rose-500/10 text-rose-300'
              : isDark
              ? 'bg-slate-800/90 border-slate-700 text-slate-100 hover:border-slate-600'
              : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400'
          }`}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
        >
          <span className={value ? 'font-medium truncate' : 'text-slate-400'}>
            {value || placeholder}
          </span>
          <span className="text-[10px] text-slate-400 shrink-0 ml-2">▼</span>
        </button>

        {isOpen && (
          <div
            className={`absolute top-full left-0 right-0 mt-1.5 z-50 rounded-xl border shadow-2xl p-2 space-y-1.5 animate-fadeIn ${
              isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            {/* Search Input inside Combobox */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                autoFocus
                placeholder="Search activities..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border outline-none ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                    : 'bg-slate-50 border-slate-300 text-slate-800 focus:border-blue-500'
                }`}
              />
            </div>

            <div className="max-h-48 overflow-y-auto space-y-0.5">
              {filtered.length === 0 ? (
                <div className="py-2 px-3 text-[11px] text-slate-400 text-center">
                  {activities.length === 0 ? 'No activities in loaded event log' : 'No matching activities'}
                </div>
              ) : (
                filtered.map((act) => {
                  const isSelected = act === value;
                  return (
                    <button
                      key={act}
                      type="button"
                      onClick={() => {
                        onChange(act);
                        setIsOpen(false);
                        setSearch('');
                      }}
                      className={`w-full px-2.5 py-1.5 text-xs rounded-lg flex items-center justify-between text-left cursor-pointer transition-colors ${
                        isSelected
                          ? isDark
                            ? 'bg-sky-500/20 text-sky-300 font-semibold'
                            : 'bg-blue-50 text-blue-700 font-semibold'
                          : isDark
                          ? 'hover:bg-slate-800 text-slate-200'
                          : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <span className="truncate">{act}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0 ml-2" />}
                    </button>
                  );
                })
              )}
            </div>

            <div className="pt-1 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span>Showing {filtered.length} of {activities.length}</span>
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setIsOpen(false);
                  }}
                  className="hover:underline text-rose-400 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {error && <p className="text-[11px] text-rose-500 font-medium">{error}</p>}
    </div>
  );
};

export const RuleBuilderDrawer: React.FC<RuleBuilderDrawerProps> = ({
  isOpen,
  onClose,
  onSaveRule,
  editingRule: propEditingRule,
  initialRule,
  initialTemplate,
  preselectedTemplate,
  preselectedActivity,
  existingRules = [],
  allActivities = [],
  availableAttributes = [],
  theme = 'light',
  layoutMode = 'overlay',
  showBackdrop = false,
}) => {
  const activeEditingRule = propEditingRule || initialRule || null;
  const isDark = theme === 'dark';

  // Form state
  const [ruleType, setRuleType] = useState<RuleType>('directly_follows');
  const [activityA, setActivityA] = useState<string>('');
  const [activityB, setActivityB] = useState<string>('');
  const [durationValue, setDurationValue] = useState<string>('24');
  const [durationUnit, setDurationUnit] = useState<TimeUnit>('hours');
  const [minOccurrences, setMinOccurrences] = useState<number>(1);
  const [maxOccurrences, setMaxOccurrences] = useState<number>(1);
  const [customName, setCustomName] = useState<string>('');
  const [isCustomName, setIsCustomName] = useState<boolean>(false);
  const [description, setDescription] = useState<string>('');
  const [isEnabled, setIsEnabled] = useState<boolean>(true);

  // Scoped assertions state (Vacuous Truth Elimination)
  const [scopeEnabled, setScopeEnabled] = useState<boolean>(false);
  const [scopeAttribute, setScopeAttribute] = useState<string>('');
  const [scopeOperator, setScopeOperator] = useState<AttributeOperator>('equals');
  const [scopeValue, setScopeValue] = useState<string>('');

  // Synchronize state on drawer open or editingRule change
  useEffect(() => {
    if (!isOpen) return;

    if (activeEditingRule) {
      setRuleType(activeEditingRule.ruleType);
      setActivityA(getRuleSource(activeEditingRule));
      setActivityB(getRuleTarget(activeEditingRule));
      setMinOccurrences(activeEditingRule.minOccurrences || 1);
      setMaxOccurrences(activeEditingRule.maxOccurrences || 1);
      setCustomName(activeEditingRule.name || '');
      setIsCustomName(true);
      setDescription(activeEditingRule.description || '');
      setIsEnabled(isRuleActive(activeEditingRule));

      if (activeEditingRule.scopeCondition) {
        setScopeEnabled(true);
        setScopeAttribute(activeEditingRule.scopeCondition.attribute || '');
        setScopeOperator(activeEditingRule.scopeCondition.operator || 'equals');
        setScopeValue(String(activeEditingRule.scopeCondition.value ?? ''));
      } else {
        setScopeEnabled(false);
        setScopeAttribute('');
        setScopeOperator('equals');
        setScopeValue('');
      }

      // Decompose SLA max duration seconds into optimal unit
      if (activeEditingRule.ruleType === 'sla_max_duration' && activeEditingRule.maxDurationSeconds) {
        const sec = activeEditingRule.maxDurationSeconds;
        if (sec % 86400 === 0) {
          setDurationValue(String(sec / 86400));
          setDurationUnit('days');
        } else if (sec % 3600 === 0) {
          setDurationValue(String(sec / 3600));
          setDurationUnit('hours');
        } else if (sec % 60 === 0) {
          setDurationValue(String(sec / 60));
          setDurationUnit('minutes');
        } else {
          setDurationValue(String(sec));
          setDurationUnit('seconds');
        }
      } else {
        setDurationValue('24');
        setDurationUnit('hours');
      }
    } else {
      // Determine template if passed via string or partial object
      let templateCandidate: RuleType = 'directly_follows';
      if (typeof initialTemplate === 'string') {
        templateCandidate = initialTemplate;
      } else if (initialTemplate && typeof initialTemplate === 'object' && initialTemplate.ruleType) {
        templateCandidate = initialTemplate.ruleType;
      } else if (preselectedTemplate) {
        templateCandidate = preselectedTemplate;
      }

      setRuleType(templateCandidate);
      const defaultA = allActivities[0] || '';
      const defaultB = allActivities[1] || allActivities[0] || '';

      if (initialTemplate && typeof initialTemplate === 'object') {
        setActivityA(preselectedActivity || initialTemplate.activityA || initialTemplate.sourceActivity || defaultA);
        setActivityB(initialTemplate.activityB || initialTemplate.targetActivity || defaultB);
        setMinOccurrences(initialTemplate.minOccurrences || 1);
        setMaxOccurrences(initialTemplate.maxOccurrences || 1);
        setCustomName(initialTemplate.name || '');
        setIsCustomName(!!initialTemplate.name);
        setDescription(initialTemplate.description || '');
        if (initialTemplate.scopeCondition) {
          setScopeEnabled(true);
          setScopeAttribute(initialTemplate.scopeCondition.attribute || '');
          setScopeOperator(initialTemplate.scopeCondition.operator || 'equals');
          setScopeValue(String(initialTemplate.scopeCondition.value ?? ''));
        } else {
          setScopeEnabled(false);
          setScopeAttribute('');
          setScopeOperator('equals');
          setScopeValue('');
        }
      } else {
        setActivityA(preselectedActivity || defaultA);
        setActivityB(defaultB);
        setMinOccurrences(1);
        setMaxOccurrences(1);
        setCustomName('');
        setIsCustomName(false);
        setDescription('');
        setScopeEnabled(false);
        setScopeAttribute('');
        setScopeOperator('equals');
        setScopeValue('');
      }

      setDurationValue('24');
      setDurationUnit('hours');
      setIsEnabled(true);
    }
  }, [isOpen, activeEditingRule, initialTemplate, preselectedTemplate, preselectedActivity, allActivities]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Auto-generate rule name if not manually customized
  const autoGeneratedName = useMemo(() => {
    const actA = activityA || '[Activity A]';
    const actB = activityB || '[Activity B]';
    switch (ruleType) {
      case 'directly_follows':
        return `${actA} directly followed by ${actB}`;
      case 'eventually_follows':
        return `${actA} must precede ${actB}`;
      case 'mandatory':
        return `${actA} is mandatory${minOccurrences > 1 ? ` (min ${minOccurrences}x)` : ''}`;
      case 'forbidden':
        return `${actA} is strictly forbidden`;
      case 'sla_max_duration':
        return `SLA: ${actA} to ${actB} <= ${durationValue || 0} ${durationUnit}`;
      case 'max_repetitions':
        return `Max repetitions: ${actA} <= ${maxOccurrences || 1}x`;
      case 'max_activity_occurrences':
        return `Max occurrences: ${actA} <= ${maxOccurrences || 1}x`;
      case 'max_transition_repeats':
        return `Max repeat transition: ${actA} -> ${actB} <= ${maxOccurrences || 1}x`;
      case 'forbidden_transition':
        return `Forbidden transition: ${actA} -> ${actB}`;
      default:
        return `${actA} rule`;
    }
  }, [ruleType, activityA, activityB, durationValue, durationUnit, minOccurrences, maxOccurrences]);

  const resolvedName = (isCustomName && customName.trim() ? customName.trim() : autoGeneratedName) || `${activityA || 'Rule'} rule`;

  // Computed SLA Seconds
  const computedSlaSeconds = useMemo(() => {
    const val = parseFloat(durationValue);
    if (!val || val <= 0 || !Number.isFinite(val)) return 0;
    return val * UNIT_MULTIPLIERS[durationUnit];
  }, [durationValue, durationUnit]);

  const isBinary = ['directly_follows', 'eventually_follows', 'sla_max_duration'].includes(ruleType);

  // Tier 1: Blocking validation errors
  const validationErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    if (!activityA.trim()) {
      errors.activityA = 'Primary activity is required.';
    }
    if (isBinary && !activityB.trim()) {
      errors.activityB = 'Target activity is required.';
    }
    if (ruleType === 'sla_max_duration') {
      const val = parseFloat(durationValue);
      if (!durationValue || isNaN(val) || val <= 0 || !Number.isFinite(val)) {
        errors.duration = 'Please enter a positive duration threshold greater than 0.';
      }
      if (activityA.trim() && activityB.trim() && activityA.trim() === activityB.trim()) {
        errors.activityB = 'SLA requires distinct Source and Target activities.';
      }
    }
    if (ruleType === 'mandatory') {
      if (!minOccurrences || minOccurrences < 1 || !Number.isInteger(minOccurrences)) {
        errors.minOccurrences = 'Minimum occurrences must be an integer >= 1.';
      }
    }
    if (ruleType === 'max_repetitions') {
      if (!maxOccurrences || maxOccurrences < 1 || !Number.isInteger(maxOccurrences)) {
        errors.maxOccurrences = 'Maximum occurrences must be an integer >= 1.';
      }
    }
    if (scopeEnabled) {
      if (!scopeAttribute.trim()) {
        errors.scopeAttribute = 'Attribute name is required when scoping is enabled.';
      }
      if (scopeValue.trim() === '') {
        errors.scopeValue = 'Threshold or comparison value is required.';
      }
    }
    if (!resolvedName.trim()) {
      errors.name = 'Rule title cannot be empty.';
    }
    return errors;
  }, [ruleType, isBinary, activityA, activityB, durationValue, minOccurrences, maxOccurrences, resolvedName, scopeEnabled, scopeAttribute, scopeValue]);

  const isValid = Object.keys(validationErrors).length === 0;

  // Tier 2: Non-blocking contradiction detection against existing rules
  const contradictionWarnings = useMemo(() => {
    if (!isValid) return [];

    const scopeCondition: AttributeCondition | undefined =
      scopeEnabled && scopeAttribute.trim()
        ? {
            attribute: scopeAttribute.trim(),
            operator: scopeOperator,
            value:
              !Number.isNaN(Number(scopeValue)) && scopeValue.trim() !== ''
                ? Number(scopeValue)
                : scopeValue.trim(),
          }
        : undefined;

    const draftRule: ConformanceRule = {
      id: activeEditingRule?.id || 'draft-rule',
      name: resolvedName,
      ruleType,
      sourceActivity: activityA.trim(),
      activityA: activityA.trim(),
      targetActivity: isBinary ? activityB.trim() : undefined,
      activityB: isBinary ? activityB.trim() : undefined,
      maxDurationSeconds: ruleType === 'sla_max_duration' ? computedSlaSeconds : undefined,
      minOccurrences: ruleType === 'mandatory' ? minOccurrences : undefined,
      maxOccurrences: ruleType === 'max_repetitions' ? maxOccurrences : undefined,
      scopeCondition,
      isEnabled: true,
      enabled: true,
    };

    const simulatedRules = [
      ...existingRules.filter((r) => r.id !== (activeEditingRule?.id || 'draft-rule')),
      draftRule,
    ];

    return validateRules(simulatedRules).filter((w) => w.ruleIds.includes(draftRule.id));
  }, [isValid, ruleType, isBinary, activityA, activityB, computedSlaSeconds, minOccurrences, maxOccurrences, resolvedName, activeEditingRule, existingRules, scopeEnabled, scopeAttribute, scopeOperator, scopeValue]);

  // Semantic Preview data
  const semanticPreview = useMemo(() => {
    const actA = activityA || '[Activity A]';
    const actB = activityB || '[Activity B]';

    switch (ruleType) {
      case 'directly_follows':
        return {
          formula: `${actA} ──▶ ${actB}`,
          explanation: `Whenever "${actA}" occurs in a case, the immediate next event must be "${actB}". Any intervening steps, or terminating the case without "${actB}", will be recorded as a violation.`,
          note: `Vacuously satisfied if "${actA}" does not occur in the trace.`,
        };
      case 'eventually_follows':
        return {
          formula: `${actA} ┄(···)┄▶ ${actB}`,
          explanation: `Whenever "${actA}" occurs in a case, "${actB}" must appear at some point later in the trace. Intermediate steps between them are permitted.`,
          note: `Fails if "${actA}" occurs but "${actB}" is never reached.`,
        };
      case 'mandatory':
        return {
          formula: `${actA} ∈ Trace (min ${minOccurrences}x)`,
          explanation: `"${actA}" is mandatory and must appear at least ${minOccurrences} time(s) in every case trace.`,
          note: `Cases omitting "${actA}" will be flagged as non-compliant.`,
        };
      case 'forbidden':
        return {
          formula: `${actA} ∉ Trace`,
          explanation: `"${actA}" is strictly prohibited and must NEVER occur in any case trace.`,
          note: `Each occurrence of "${actA}" generates an independent violation.`,
        };
      case 'sla_max_duration': {
        const val = parseFloat(durationValue) || 0;
        return {
          formula: `t(${actB}) - t(${actA}) ≤ ${val} ${durationUnit} (${computedSlaSeconds.toLocaleString()}s)`,
          explanation: `The duration elapsed between "${actA}" and subsequent "${actB}" must not exceed ${val} ${durationUnit}.`,
          note: `Transitions taking longer than ${val} ${durationUnit} will be recorded as SLA breaches.`,
        };
      }
      case 'max_repetitions':
      case 'max_activity_occurrences':
        return {
          formula: `count(${actA}) ≤ ${maxOccurrences}x`,
          explanation: `The activity "${actA}" must not occur more than ${maxOccurrences} time(s) within any single case trace. Any excess occurrences will be flagged as loop limit breaches.`,
          note: `Traces where "${actA}" occurs <= ${maxOccurrences} times (including 0 times) are fully compliant.`,
        };
      case 'max_transition_repeats':
        return {
          formula: `repeats(${actA} ──▶ ${actB}) ≤ ${maxOccurrences}x`,
          explanation: `The transition from "${actA}" directly to "${actB}" must not occur more than ${maxOccurrences} time(s) in a single trace.`,
          note: `Traces repeating this transition within the threshold are compliant.`,
        };
      case 'forbidden_transition':
        return {
          formula: `(${actA} ──▶ ${actB}) ∉ Trace`,
          explanation: `The transition from "${actA}" directly to "${actB}" is strictly forbidden and must never occur.`,
          note: `Any case containing an immediate step from "${actA}" to "${actB}" will be flagged as a violation.`,
        };
      default:
        return {
          formula: `${actA} ──▶ ${actB}`,
          explanation: `Enforces conformance rule "${ruleType}" between "${actA}" and "${actB}".`,
          note: `Trace compliance will be evaluated against this requirement.`,
        };
    }
  }, [ruleType, activityA, activityB, durationValue, durationUnit, minOccurrences, maxOccurrences, computedSlaSeconds]);

  // Save handler
  const handleSave = useCallback(() => {
    if (!isValid) return;

    const scopeCondition: AttributeCondition | undefined =
      scopeEnabled && scopeAttribute.trim()
        ? {
            attribute: scopeAttribute.trim(),
            operator: scopeOperator,
            value:
              !Number.isNaN(Number(scopeValue)) && scopeValue.trim() !== ''
                ? Number(scopeValue)
                : scopeValue.trim(),
          }
        : undefined;

    const finalRule: ConformanceRule = {
      id: activeEditingRule ? activeEditingRule.id : `rule_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: resolvedName,
      ruleType,
      sourceActivity: activityA.trim(),
      activityA: activityA.trim(),
      targetActivity: isBinary ? activityB.trim() : undefined,
      activityB: isBinary ? activityB.trim() : undefined,
      maxDurationSeconds: ruleType === 'sla_max_duration' ? computedSlaSeconds : undefined,
      minOccurrences: ruleType === 'mandatory' ? minOccurrences : undefined,
      maxOccurrences: ruleType === 'max_repetitions' ? maxOccurrences : undefined,
      description: description.trim() || undefined,
      scopeCondition,
      enabled: isEnabled,
      isEnabled: isEnabled,
      createdAt: activeEditingRule?.createdAt || Date.now(),
    };

    onSaveRule(finalRule);
    onClose();
  }, [isValid, activeEditingRule, resolvedName, ruleType, activityA, isBinary, activityB, computedSlaSeconds, minOccurrences, maxOccurrences, description, isEnabled, onSaveRule, onClose, scopeEnabled, scopeAttribute, scopeOperator, scopeValue]);

  if (layoutMode === 'split' && !isOpen) {
    return null;
  }

  const isSplit = layoutMode === 'split';
  const themeCls = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-800';

  return (
    <>
      {/* Optional Backdrop (disabled by default so canvas activities stay legible) */}
      {!isSplit && showBackdrop && (
        <div
          className={`fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 transition-opacity duration-300 ease-in-out ${
            isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Rule Builder Panel (split-pane docked or non-fading right overlay) */}
      <aside
        role="dialog"
        aria-modal={!isSplit && showBackdrop ? 'true' : 'false'}
        aria-labelledby="rule-builder-title"
        className={
          isSplit
            ? `h-full w-full flex flex-col border-l ${themeCls}`
            : `fixed inset-y-0 right-0 w-full sm:w-[480px] md:w-[520px] z-50 flex flex-col border-l shadow-2xl transition-transform duration-300 ease-in-out ${
                isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
              } ${themeCls}`
        }
      >
        {/* Drawer Header */}
        <div className={`px-5 py-4 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${isDark ? 'bg-sky-500/10 text-sky-400' : 'bg-blue-50 text-blue-600'}`}>
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 id="rule-builder-title" className="text-sm font-bold tracking-tight">
                {activeEditingRule ? 'Edit Conformance Rule' : 'Create Conformance Rule'}
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Declarative SOP constraints evaluated across all trace cases
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-slate-200' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-800'
            }`}
            aria-label="Close rule builder drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Section 1: Template Selector (5 Cards) */}
          <div className="space-y-2">
            <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              1. Select Rule Template
            </label>
            <div className="grid grid-cols-2 gap-2">
              {/* Directly Follows */}
              <button
                type="button"
                onClick={() => setRuleType('directly_follows')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  ruleType === 'directly_follows'
                    ? isDark
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300 ring-1 ring-sky-500/30'
                      : 'bg-blue-50 border-blue-400 text-blue-700 ring-1 ring-blue-300'
                    : isDark
                    ? 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <ArrowRight className="w-4 h-4 text-cyan-500" />
                  <span className="text-[10px] font-mono font-bold">A → B</span>
                </div>
                <span className="text-xs font-bold">Directly Follows</span>
                <span className="text-[10px] opacity-75 mt-0.5">Strict immediate succession</span>
              </button>

              {/* Eventually Follows */}
              <button
                type="button"
                onClick={() => setRuleType('eventually_follows')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  ruleType === 'eventually_follows'
                    ? isDark
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300 ring-1 ring-sky-500/30'
                      : 'bg-blue-50 border-blue-400 text-blue-700 ring-1 ring-blue-300'
                    : isDark
                    ? 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <ChevronsRight className="w-4 h-4 text-blue-500" />
                  <span className="text-[10px] font-mono font-bold">A ┄▶ B</span>
                </div>
                <span className="text-xs font-bold">Eventually Follows</span>
                <span className="text-[10px] opacity-75 mt-0.5">Precedence with steps</span>
              </button>

              {/* Mandatory Existence */}
              <button
                type="button"
                onClick={() => setRuleType('mandatory')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  ruleType === 'mandatory'
                    ? isDark
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 ring-1 ring-emerald-500/30'
                      : 'bg-emerald-50 border-emerald-400 text-emerald-700 ring-1 ring-emerald-300'
                    : isDark
                    ? 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-[10px] font-mono font-bold">A ∈ T</span>
                </div>
                <span className="text-xs font-bold">Mandatory</span>
                <span className="text-[10px] opacity-75 mt-0.5">Must appear in trace</span>
              </button>

              {/* Forbidden Activity */}
              <button
                type="button"
                onClick={() => setRuleType('forbidden')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  ruleType === 'forbidden'
                    ? isDark
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 ring-1 ring-rose-500/30'
                      : 'bg-rose-50 border-rose-400 text-rose-700 ring-1 ring-rose-300'
                    : isDark
                    ? 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <Ban className="w-4 h-4 text-rose-500" />
                  <span className="text-[10px] font-mono font-bold">A ∉ T</span>
                </div>
                <span className="text-xs font-bold">Forbidden</span>
                <span className="text-[10px] opacity-75 mt-0.5">Strict prohibition</span>
              </button>

              {/* SLA Max Duration */}
              <button
                type="button"
                onClick={() => setRuleType('sla_max_duration')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  ruleType === 'sla_max_duration'
                    ? isDark
                      ? 'bg-purple-500/15 border-purple-500/40 text-purple-300 ring-1 ring-purple-500/30'
                      : 'bg-purple-50 border-purple-400 text-purple-700 ring-1 ring-purple-300'
                    : isDark
                    ? 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <Clock className="w-4 h-4 text-purple-500" />
                  <span className="text-[10px] font-mono font-bold">Δt ≤ T_max</span>
                </div>
                <span className="text-xs font-bold">SLA Max Duration</span>
                <span className="text-[10px] opacity-75 mt-0.5">Transition lead time</span>
              </button>

              {/* Max Repetitions (Loop Limit) */}
              <button
                type="button"
                onClick={() => setRuleType('max_repetitions')}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  ruleType === 'max_repetitions'
                    ? isDark
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 ring-1 ring-amber-500/30'
                      : 'bg-amber-50 border-amber-400 text-amber-700 ring-1 ring-amber-300'
                    : isDark
                    ? 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <RotateCcw className="w-4 h-4 text-amber-500" />
                  <span className="text-[10px] font-mono font-bold">A ≤ Nx</span>
                </div>
                <span className="text-xs font-bold">Max Repetitions</span>
                <span className="text-[10px] opacity-75 mt-0.5">Loop limit per case</span>
              </button>
            </div>
          </div>

          {/* Section 2: Activity Selection */}
          <div className="space-y-3">
            <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              2. Activity Scope
            </label>

            <ActivityCombobox
              label={isBinary ? 'Source Activity (A)' : 'Target Activity (A)'}
              value={activityA}
              onChange={setActivityA}
              activities={allActivities}
              placeholder="Select activity..."
              error={validationErrors.activityA}
              theme={theme}
            />

            {isBinary && (
              <ActivityCombobox
                label="Target Activity (B)"
                value={activityB}
                onChange={setActivityB}
                activities={allActivities}
                placeholder="Select following activity..."
                error={validationErrors.activityB}
                theme={theme}
              />
            )}
          </div>

          {/* Section 3: Parameters for SLA or Mandatory */}
          {ruleType === 'sla_max_duration' && (
            <div className="space-y-2">
              <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                3. SLA Duration Threshold
              </label>

              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    value={durationValue}
                    onChange={(e) => setDurationValue(e.target.value)}
                    placeholder="e.g. 24"
                    className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                      validationErrors.duration
                        ? 'border-rose-500 bg-rose-500/10'
                        : isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                        : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                    }`}
                  />
                </div>

                <div className="w-36">
                  <select
                    value={durationUnit}
                    onChange={(e) => setDurationUnit(e.target.value as TimeUnit)}
                    className={`w-full px-3 py-2 rounded-xl text-xs border outline-none cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-100'
                        : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <option value="seconds">Seconds</option>
                    <option value="minutes">Minutes</option>
                    <option value="hours">Hours</option>
                    <option value="days">Days</option>
                  </select>
                </div>
              </div>

              {validationErrors.duration ? (
                <p className="text-[11px] text-rose-500 font-medium">{validationErrors.duration}</p>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Equivalent to {computedSlaSeconds.toLocaleString()} seconds
                </p>
              )}
            </div>
          )}

          {ruleType === 'mandatory' && (
            <div className="space-y-2">
              <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                3. Minimum Occurrences
              </label>
              <div className="w-36">
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={minOccurrences}
                  onChange={(e) => setMinOccurrences(parseInt(e.target.value, 10) || 1)}
                  className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                    validationErrors.minOccurrences
                      ? 'border-rose-500 bg-rose-500/10'
                      : isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                      : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                  }`}
                />
              </div>
              {validationErrors.minOccurrences && (
                <p className="text-[11px] text-rose-500 font-medium">{validationErrors.minOccurrences}</p>
              )}
            </div>
          )}

          {ruleType === 'max_repetitions' && (
            <div className="space-y-2">
              <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                3. Maximum Allowed Occurrences (Loop Limit)
              </label>
              <div className="w-36">
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={maxOccurrences}
                  onChange={(e) => setMaxOccurrences(parseInt(e.target.value, 10) || 1)}
                  className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                    validationErrors.maxOccurrences
                      ? 'border-rose-500 bg-rose-500/10'
                      : isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                      : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                  }`}
                />
              </div>
              {validationErrors.maxOccurrences ? (
                <p className="text-[11px] text-rose-500 font-medium">{validationErrors.maxOccurrences}</p>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Allows at most {maxOccurrences} occurrence{maxOccurrences > 1 ? 's' : ''} of '{activityA || 'Activity'}'.
                </p>
              )}
            </div>
          )}

          {/* Section 4: Case Scope & Conditions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                4. Case Scope &amp; Conditions (Optional)
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={scopeEnabled}
                  onChange={(e) => setScopeEnabled(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer"
                />
                <span className={`text-[11px] font-medium ${scopeEnabled ? (isDark ? 'text-sky-400' : 'text-blue-600') : 'text-slate-400'}`}>
                  {scopeEnabled ? 'Scope Condition Active' : 'All Cases (Unscoped)'}
                </span>
              </label>
            </div>

            {scopeEnabled ? (
              <div className={`p-3.5 rounded-xl border space-y-3 ${isDark ? 'bg-slate-800/50 border-slate-700/80' : 'bg-slate-50 border-slate-200'}`}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                  <Filter className="w-3.5 h-3.5 mt-0.5 text-blue-500 shrink-0" />
                  <span>
                    <strong className="text-slate-700 dark:text-slate-200 font-semibold">Vacuous Truth Elimination:</strong> Cases not matching this condition are excluded from the rule denominator rather than counted as compliant.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Case Attribute
                    </label>
                    <input
                      type="text"
                      list="conformance-attributes-list"
                      value={scopeAttribute}
                      onChange={(e) => setScopeAttribute(e.target.value)}
                      placeholder="e.g. loan_amount"
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs border outline-none ${
                        validationErrors.scopeAttribute
                          ? 'border-rose-500 bg-rose-500/10'
                          : isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                          : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                      }`}
                    />
                    {availableAttributes && availableAttributes.length > 0 && (
                      <datalist id="conformance-attributes-list">
                        {availableAttributes.map((attr) => (
                          <option key={attr} value={attr} />
                        ))}
                      </datalist>
                    )}
                    {validationErrors.scopeAttribute && (
                      <p className="text-[10px] text-rose-500 mt-0.5">{validationErrors.scopeAttribute}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Operator
                    </label>
                    <select
                      value={scopeOperator}
                      onChange={(e) => setScopeOperator(e.target.value as AttributeOperator)}
                      className={`w-full px-2 py-1.5 rounded-lg text-xs border outline-none cursor-pointer ${
                        isDark ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-300 text-slate-800'
                      }`}
                    >
                      <option value="equals">= Equals</option>
                      <option value="not_equals">≠ Not Equals</option>
                      <option value="greater_than">&gt; Greater Than</option>
                      <option value="greater_than_or_equal">≥ Greater Than or Equal</option>
                      <option value="less_than">&lt; Less Than</option>
                      <option value="less_than_or_equal">≤ Less Than or Equal</option>
                      <option value="contains">Contains text</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Threshold / Value
                    </label>
                    <input
                      type="text"
                      value={scopeValue}
                      onChange={(e) => setScopeValue(e.target.value)}
                      placeholder="e.g. 100000"
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs border outline-none ${
                        validationErrors.scopeValue
                          ? 'border-rose-500 bg-rose-500/10'
                          : isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                          : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                      }`}
                    />
                    {validationErrors.scopeValue && (
                      <p className="text-[10px] text-rose-500 mt-0.5">{validationErrors.scopeValue}</p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">
                Rule applies unconditionally across all cases in the event log.
              </p>
            )}
          </div>

          {/* Section 5: Metadata & Rule Naming */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                5. Rule Title &amp; Notes
              </label>
              {isCustomName && (
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomName(false);
                    setCustomName('');
                  }}
                  className="text-[11px] text-sky-500 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset to Auto Title
                </button>
              )}
            </div>

            <div>
              <input
                type="text"
                value={isCustomName ? customName : autoGeneratedName}
                onChange={(e) => {
                  setIsCustomName(true);
                  setCustomName(e.target.value);
                }}
                placeholder="Rule title..."
                className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                  validationErrors.name
                    ? 'border-rose-500 bg-rose-500/10'
                    : isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                    : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                }`}
              />
              {validationErrors.name && (
                <p className="text-[11px] text-rose-500 font-medium mt-1">{validationErrors.name}</p>
              )}
            </div>

            <div>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional SOP reference code or regulatory policy notes..."
                className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-sky-500'
                    : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                }`}
              />
            </div>
          </div>

          {/* Section 5: Live Semantic Preview Card */}
          <div className={`p-4 rounded-xl border space-y-2 ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
            <div className="flex items-center gap-2 text-xs font-bold text-sky-500">
              <Info className="w-4 h-4" />
              <span>Live Semantic Summary</span>
            </div>

            <div className="font-mono text-xs font-semibold px-2 py-1 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 inline-block">
              {semanticPreview.formula}
            </div>

            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {semanticPreview.explanation}
            </p>

            <p className="text-[11px] text-slate-400 italic">
              {semanticPreview.note}
            </p>
          </div>

          {/* Tier 2: Non-Blocking Contradiction Alert Card */}
          {contradictionWarnings.length > 0 && (
            <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 space-y-2 animate-fadeIn">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>Non-Blocking Contradiction Warning</span>
              </div>
              <ul className="text-xs text-amber-200/90 list-disc list-inside space-y-1">
                {contradictionWarnings.map((w, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {w.message}
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-300/80 italic pt-1 border-t border-amber-500/20">
                Notice: Logical conflicts do not prevent saving. Audit calculations proceed across all rules.
              </p>
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className={`p-4 border-t flex items-center justify-between gap-3 ${isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!isValid}
            onClick={handleSave}
            className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] shadow-sm shadow-blue-900/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>{activeEditingRule ? 'Update Rule' : 'Save Rule'}</span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default RuleBuilderDrawer;
