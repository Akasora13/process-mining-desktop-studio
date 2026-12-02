use std::collections::{HashMap, HashSet, VecDeque};
use quick_xml::events::Event;
use quick_xml::reader::Reader;
use serde::{Deserialize, Serialize};

use crate::process_mining::EventRecord;

/// Concurrency pair representing two activities structurally concurrent under parallel gateways (A || B)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub struct ConcurrencyPair {
    pub activity_a: String,
    pub activity_b: String,
}

/// Structural deviation transition edge detected in non-conforming cases
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StructuralDeviationEdge {
    pub source: String,
    pub target: String,
    pub case_count: usize,
    pub sample_case_ids: Vec<String>,
}

/// Detailed deviation item for an individual case trace
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BpmnDeviationDetail {
    pub r#type: String, // "missing_token" | "remaining_token" | "unmapped_activity" | "unexpected_transition"
    #[serde(skip_serializing_if = "Option::is_none")]
    pub activity: Option<String>,
    pub description: String,
}

/// Case-level token replay evaluation record
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BpmnCaseReplayRecord {
    pub case_id: String,
    pub is_compliant: bool,
    pub fitness: f64,       // 0.0 - 1.0
    pub fitness_score: f64, // 0.0 - 100.0
    pub produced_tokens: usize,
    pub consumed_tokens: usize,
    pub missing_tokens: usize,
    pub remaining_tokens: usize,
    #[serde(default)]
    pub deviations: Vec<BpmnDeviationDetail>,
}

/// Gateway structural summary
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BpmnGatewayInfo {
    pub id: String,
    pub name: String,
    pub gateway_type: String, // "parallel" | "exclusive"
    pub direction: String,    // "split" | "join" | "unspecified"
    pub incoming_count: usize,
    pub outgoing_count: usize,
}

/// Summary result of parsing a BPMN 2.0 XML model
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BpmnParseResult {
    pub process_id: String,
    pub process_name: String,
    pub tasks: Vec<String>,
    pub gateways: Vec<BpmnGatewayInfo>,
    pub sequence_flows_count: usize,
    pub places_count: usize,
    pub transitions_count: usize,
    pub concurrency_pairs: Vec<ConcurrencyPair>,
}

pub type BpmnModelSummary = BpmnParseResult;

/// Comprehensive result of token-based replay against a reference model (BPMN or Golden Variant)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BpmnReplayResult {
    pub reference_type: String, // "bpmn" | "golden_variant"
    pub reference_name: String,
    pub overall_fitness: f64,       // 0.0 - 1.0
    pub overall_fitness_score: f64, // 0.0 - 100.0
    pub total_cases: usize,
    pub compliant_cases: usize,
    pub non_compliant_cases: usize,
    pub total_produced_tokens: usize,
    pub total_consumed_tokens: usize,
    pub total_missing_tokens: usize,
    pub total_remaining_tokens: usize,
    pub deviating_edges: Vec<StructuralDeviationEdge>,
    pub concurrency_pairs: Vec<ConcurrencyPair>,
    pub case_records: Vec<BpmnCaseReplayRecord>,
}

/// Gateway direction specification
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GatewayDirection {
    Diverging, // Split
    Converging, // Join
    Unspecified,
}

/// BPMN node types
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BpmnNodeType {
    StartEvent,
    EndEvent,
    IntermediateEvent,
    Task { task_type: String },
    ParallelGateway { direction: GatewayDirection },
    ExclusiveGateway { direction: GatewayDirection },
}

/// BPMN AST Flow Node
#[derive(Debug, Clone)]
pub struct BpmnNode {
    pub id: String,
    pub name: String,
    pub node_type: BpmnNodeType,
    pub incoming: Vec<String>,
    pub outgoing: Vec<String>,
}

/// BPMN AST Sequence Flow
#[derive(Debug, Clone)]
pub struct BpmnSequenceFlow {
    pub id: String,
    pub name: Option<String>,
    pub source_ref: String,
    pub target_ref: String,
}

/// BPMN AST Model
#[derive(Debug, Clone)]
pub struct BpmnModel {
    pub process_id: String,
    pub process_name: String,
    pub nodes: HashMap<String, BpmnNode>,
    pub flows: HashMap<String, BpmnSequenceFlow>,
    pub start_events: Vec<String>,
    pub end_events: Vec<String>,
}

/// Petri Net Place
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Place {
    pub id: String,
    pub name: Option<String>,
}

/// Petri Net Transition
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Transition {
    pub id: String,
    pub label: Option<String>, // Some for visible tasks, None for silent tau transitions
    pub is_silent: bool,
    pub preset: Vec<String>,  // input place IDs
    pub postset: Vec<String>, // output place IDs
}

/// WorkFlow Net Petri Net: PN = (P, T, F, m0, mf)
#[derive(Debug, Clone)]
pub struct WorkFlowNet {
    pub places: HashMap<String, Place>,
    pub transitions: HashMap<String, Transition>,
    pub source_place: String, // p_start with m0(p_start) = 1
    pub sink_place: String,   // p_end with mf(p_end) = 1
}

impl WorkFlowNet {
    pub fn new(source_place: String, sink_place: String) -> Self {
        let mut places = HashMap::new();
        places.insert(
            source_place.clone(),
            Place {
                id: source_place.clone(),
                name: Some("Start".to_string()),
            },
        );
        places.insert(
            sink_place.clone(),
            Place {
                id: sink_place.clone(),
                name: Some("End".to_string()),
            },
        );

        Self {
            places,
            transitions: HashMap::new(),
            source_place,
            sink_place,
        }
    }

    pub fn add_place(&mut self, id: String, name: Option<String>) {
        self.places.insert(id.clone(), Place { id, name });
    }

    pub fn add_transition(
        &mut self,
        id: String,
        label: Option<String>,
        preset: Vec<String>,
        postset: Vec<String>,
    ) {
        let is_silent = label.is_none();
        self.transitions.insert(
            id.clone(),
            Transition {
                id,
                label,
                is_silent,
                preset,
                postset,
            },
        );
    }
}

/// Parses a BPMN 2.0 XML string into an operational AST
pub fn parse_bpmn_xml(bpmn_xml: &str) -> Result<BpmnModel, String> {
    let clean_xml = bpmn_xml.strip_prefix("\u{feff}").unwrap_or(bpmn_xml).trim();
    if clean_xml.is_empty() {
        return Err("BPMN XML content is empty".to_string());
    }

    let mut reader = Reader::from_str(clean_xml);
    reader.config_mut().trim_text(true);

    let mut process_id = String::new();
    let mut process_name = String::new();
    let mut nodes: HashMap<String, BpmnNode> = HashMap::new();
    let mut flows: HashMap<String, BpmnSequenceFlow> = HashMap::new();
    let mut start_events: Vec<String> = Vec::new();
    let mut end_events: Vec<String> = Vec::new();
    let mut has_root_element = false;

    // Map of flow node id to incoming/outgoing flow ids parsed from inner <incoming>/<outgoing> tags
    let mut current_node_id: Option<String> = None;
    let mut current_node_incoming: Vec<String> = Vec::new();
    let mut current_node_outgoing: Vec<String> = Vec::new();
    let mut current_subtag: Option<String> = None;

    let mut buf = Vec::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let local_name_bytes = e.local_name();
                let tag = std::str::from_utf8(local_name_bytes.as_ref()).unwrap_or("");

                match tag {
                    "incoming" => {
                        current_subtag = Some("incoming".to_string());
                    }
                    "outgoing" => {
                        current_subtag = Some("outgoing".to_string());
                    }
                    "process" => {
                        has_root_element = true;
                        for attr in e.attributes().flatten() {
                            let local = attr.key.local_name();
                            let key = std::str::from_utf8(local.as_ref()).unwrap_or("");
                            let val = attr.unescape_value().unwrap_or_default().to_string();
                            if key == "id" {
                                process_id = val;
                            } else if key == "name" {
                                process_name = val.trim().to_string();
                            }
                        }
                    }
                    "definitions" => {
                        has_root_element = true;
                        for attr in e.attributes().flatten() {
                            let local = attr.key.local_name();
                            let key = std::str::from_utf8(local.as_ref()).unwrap_or("");
                            let val = attr.unescape_value().unwrap_or_default().to_string();
                            if key == "id" && process_id.is_empty() {
                                process_id = val;
                            } else if key == "name" && process_name.is_empty() {
                                process_name = val.trim().to_string();
                            }
                        }
                    }
                    _ => {
                        if let Some((node_id, node)) = parse_flow_node(&e, tag)? {
                            current_node_id = Some(node_id.clone());
                            current_node_incoming.clear();
                            current_node_outgoing.clear();
                            nodes.insert(node_id, node);
                        } else if tag == "sequenceFlow"
                            && let Some(flow) = parse_sequence_flow(&e)?
                        {
                            flows.insert(flow.id.clone(), flow);
                        }
                    }
                }
            }
            Ok(Event::Empty(e)) => {
                let local_name_bytes = e.local_name();
                let tag = std::str::from_utf8(local_name_bytes.as_ref()).unwrap_or("");

                if tag == "definitions" || tag == "process" {
                    has_root_element = true;
                    for attr in e.attributes().flatten() {
                        let local = attr.key.local_name();
                        let key = std::str::from_utf8(local.as_ref()).unwrap_or("");
                        let val = attr.unescape_value().unwrap_or_default().to_string();
                        if key == "id" && process_id.is_empty() {
                            process_id = val;
                        } else if key == "name" && process_name.is_empty() {
                            process_name = val.trim().to_string();
                        }
                    }
                }

                if let Some((node_id, node)) = parse_flow_node(&e, tag)? {
                    nodes.insert(node_id, node);
                } else if tag == "sequenceFlow"
                    && let Some(flow) = parse_sequence_flow(&e)?
                {
                    flows.insert(flow.id.clone(), flow);
                }
            }
            Ok(Event::Text(e)) => {
                if let Some(ref subtag) = current_subtag {
                    let text = e.unescape().unwrap_or_default().trim().to_string();
                    if !text.is_empty() {
                        if subtag == "incoming" {
                            current_node_incoming.push(text);
                        } else if subtag == "outgoing" {
                            current_node_outgoing.push(text);
                        }
                    }
                }
            }
            Ok(Event::End(e)) => {
                let local_name_bytes = e.local_name();
                let tag = std::str::from_utf8(local_name_bytes.as_ref()).unwrap_or("");

                if tag == "incoming" || tag == "outgoing" {
                    current_subtag = None;
                } else if let Some(ref node_id) = current_node_id {
                    // Update incoming/outgoing flows for the current node
                    if let Some(node) = nodes.get_mut(node_id) {
                        if !current_node_incoming.is_empty() {
                            node.incoming.append(&mut current_node_incoming);
                        }
                        if !current_node_outgoing.is_empty() {
                            node.outgoing.append(&mut current_node_outgoing);
                        }
                    }
                    current_node_id = None;
                }
            }
            Ok(Event::Eof) => break,
            Err(err) => return Err(format!("XML parse error: {}", err)),
            _ => {}
        }
        buf.clear();
    }

    if !has_root_element {
        return Err("BPMN XML must contain a <definitions> or <process> element".to_string());
    }

    if process_id.is_empty() {
        process_id = "BpmnProcess".to_string();
    }
    if process_name.is_empty() {
        process_name = process_id.clone();
    }

    // Correlate sequenceFlow sourceRef / targetRef with node incoming / outgoing if not populated via child tags
    for (flow_id, flow) in &flows {
        if let Some(src_node) = nodes.get_mut(&flow.source_ref)
            && !src_node.outgoing.contains(flow_id)
        {
            src_node.outgoing.push(flow_id.clone());
        }
        if let Some(tgt_node) = nodes.get_mut(&flow.target_ref)
            && !tgt_node.incoming.contains(flow_id)
        {
            tgt_node.incoming.push(flow_id.clone());
        }
    }

    // Refine gateway directions and categorize start/end events
    for (id, node) in nodes.iter_mut() {
        match &mut node.node_type {
            BpmnNodeType::StartEvent => {
                start_events.push(id.clone());
            }
            BpmnNodeType::EndEvent => {
                end_events.push(id.clone());
            }
            BpmnNodeType::ParallelGateway {
                direction: dir @ GatewayDirection::Unspecified,
            }
            | BpmnNodeType::ExclusiveGateway {
                direction: dir @ GatewayDirection::Unspecified,
            } => {
                if node.incoming.len() <= 1 && node.outgoing.len() > 1 {
                    *dir = GatewayDirection::Diverging;
                } else if node.incoming.len() > 1 && node.outgoing.len() <= 1 {
                    *dir = GatewayDirection::Converging;
                }
            }
            _ => {}
        }
    }

    // Ensure deterministic ordering across executions
    start_events.sort();
    end_events.sort();

    Ok(BpmnModel {
        process_id,
        process_name,
        nodes,
        flows,
        start_events,
        end_events,
    })
}

fn parse_flow_node(
    e: &quick_xml::events::BytesStart,
    tag: &str,
) -> Result<Option<(String, BpmnNode)>, String> {
    let mut id = String::new();
    let mut name = String::new();
    let mut gateway_direction = GatewayDirection::Unspecified;

    for attr in e.attributes().flatten() {
        let local = attr.key.local_name();
        let key = std::str::from_utf8(local.as_ref()).unwrap_or("");
        let val = attr.unescape_value().unwrap_or_default().to_string();
        match key {
            "id" => id = val,
            "name" => name = val.trim().to_string(),
            "gatewayDirection" => {
                if val.eq_ignore_ascii_case("Diverging") {
                    gateway_direction = GatewayDirection::Diverging;
                } else if val.eq_ignore_ascii_case("Converging") {
                    gateway_direction = GatewayDirection::Converging;
                }
            }
            _ => {}
        }
    }

    if id.is_empty() {
        return Ok(None);
    }

    let node_type = match tag {
        "startEvent" => BpmnNodeType::StartEvent,
        "endEvent" => BpmnNodeType::EndEvent,
        "intermediateCatchEvent" | "intermediateThrowEvent" => BpmnNodeType::IntermediateEvent,
        "task" | "userTask" | "serviceTask" | "manualTask" | "businessRuleTask" | "scriptTask"
        | "sendTask" | "receiveTask" => {
            if name.is_empty() {
                name = id.clone();
            }
            BpmnNodeType::Task {
                task_type: tag.to_string(),
            }
        }
        "parallelGateway" => BpmnNodeType::ParallelGateway {
            direction: gateway_direction,
        },
        "exclusiveGateway" => BpmnNodeType::ExclusiveGateway {
            direction: gateway_direction,
        },
        _ => return Ok(None),
    };

    Ok(Some((
        id.clone(),
        BpmnNode {
            id,
            name,
            node_type,
            incoming: Vec::new(),
            outgoing: Vec::new(),
        },
    )))
}

fn parse_sequence_flow(
    e: &quick_xml::events::BytesStart,
) -> Result<Option<BpmnSequenceFlow>, String> {
    let mut id = String::new();
    let mut name = None;
    let mut source_ref = String::new();
    let mut target_ref = String::new();

    for attr in e.attributes().flatten() {
        let local = attr.key.local_name();
        let key = std::str::from_utf8(local.as_ref()).unwrap_or("");
        let val = attr.unescape_value().unwrap_or_default().to_string();
        match key {
            "id" => id = val,
            "name" => {
                let trimmed = val.trim().to_string();
                if !trimmed.is_empty() {
                    name = Some(trimmed);
                }
            }
            "sourceRef" => source_ref = val,
            "targetRef" => target_ref = val,
            _ => {}
        }
    }

    if id.is_empty() || source_ref.is_empty() || target_ref.is_empty() {
        return Ok(None);
    }

    Ok(Some(BpmnSequenceFlow {
        id,
        name,
        source_ref,
        target_ref,
    }))
}

/// Synthesizes a WorkFlow Net (Petri Net) from a parsed BPMN model
pub fn build_workflow_net_from_bpmn(model: &BpmnModel) -> Result<WorkFlowNet, String> {
    let source_place = "p_start".to_string();
    let sink_place = "p_end".to_string();
    let mut net = WorkFlowNet::new(source_place.clone(), sink_place.clone());

    // 1. Every sequence flow maps to an intermediate place
    let mut sorted_flow_ids: Vec<&String> = model.flows.keys().collect();
    sorted_flow_ids.sort();
    for flow_id in sorted_flow_ids {
        let place_id = format!("p_flow_{}", flow_id);
        net.add_place(place_id, Some(format!("Flow {}", flow_id)));
    }

    // 2. Start events: silent transition consuming from p_start into outgoing flow places
    for (idx, start_id) in model.start_events.iter().enumerate() {
        if let Some(node) = model.nodes.get(start_id) {
            let mut out_places: Vec<String> = node
                .outgoing
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            out_places.sort();
            net.add_transition(
                format!("tau_start_{}_{}", idx, start_id),
                None,
                vec![source_place.clone()],
                out_places,
            );
        }
    }

    // 3. End events: silent transitions consuming from incoming flow places into p_end
    for (idx, end_id) in model.end_events.iter().enumerate() {
        if let Some(node) = model.nodes.get(end_id) {
            let mut incoming_flows = node.incoming.clone();
            incoming_flows.sort();
            for flow_id in &incoming_flows {
                net.add_transition(
                    format!("tau_end_{}_{}_{}", idx, end_id, flow_id),
                    None,
                    vec![format!("p_flow_{}", flow_id)],
                    vec![sink_place.clone()],
                );
            }
        }
    }

    let mut sorted_node_ids: Vec<&String> = model.nodes.keys().collect();
    sorted_node_ids.sort();

    // 3b. Intermediate events: silent pass-through transitions
    for node_id in &sorted_node_ids {
        let node = &model.nodes[*node_id];
        if let BpmnNodeType::IntermediateEvent = &node.node_type {
            let mut in_places: Vec<String> = node
                .incoming
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            in_places.sort();
            let mut out_places: Vec<String> = node
                .outgoing
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            out_places.sort();
            if in_places.is_empty() || out_places.is_empty() {
                continue;
            }
            for (i, in_p) in in_places.iter().enumerate() {
                net.add_transition(
                    format!("tau_intermediate_{}_{}", node.id, i),
                    None,
                    vec![in_p.clone()],
                    out_places.clone(),
                );
            }
        }
    }

    // 4. Tasks: map each task to a visible transition
    for node_id in &sorted_node_ids {
        let node = &model.nodes[*node_id];
        if let BpmnNodeType::Task { .. } = &node.node_type {
            let mut in_places: Vec<String> = node
                .incoming
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            in_places.sort();
            let mut out_places: Vec<String> = node
                .outgoing
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            out_places.sort();

            // Place for task input
            let task_in_places = if in_places.is_empty() {
                vec![source_place.clone()]
            } else if in_places.len() == 1 {
                in_places
            } else {
                // BPMN 2.0 Uncontrolled XOR-Join: multiple incoming flows merge into a single task entry place
                let task_in_place = format!("p_task_in_{}", node.id);
                net.add_place(task_in_place.clone(), Some(format!("{} Input", node.name)));
                for (i, in_p) in in_places.iter().enumerate() {
                    net.add_transition(
                        format!("tau_task_xor_in_{}_{}", node.id, i),
                        None,
                        vec![in_p.clone()],
                        vec![task_in_place.clone()],
                    );
                }
                vec![task_in_place]
            };

            // Place for task output
            let task_out_places = if out_places.is_empty() {
                vec![sink_place.clone()]
            } else if out_places.len() == 1 {
                out_places
            } else {
                // BPMN 2.0 / Process Diagram XOR-Split: task finishes and routes token via directed XOR split
                let task_out_place = format!("p_task_out_{}", node.id);
                net.add_place(task_out_place.clone(), Some(format!("{} Output", node.name)));
                for (i, out_p) in out_places.iter().enumerate() {
                    net.add_transition(
                        format!("tau_xor_split_task_{}_{}", node.id, i),
                        None,
                        vec![task_out_place.clone()],
                        vec![out_p.clone()],
                    );
                }
                vec![task_out_place]
            };

            // Task transition
            net.add_transition(
                format!("t_task_{}", node.id),
                Some(node.name.clone()),
                task_in_places,
                task_out_places,
            );
        }
    }

    // 5. Parallel Gateways (AND)
    for node_id in &sorted_node_ids {
        let node = &model.nodes[*node_id];
        if let BpmnNodeType::ParallelGateway { direction } = &node.node_type {
            let mut in_places: Vec<String> = node
                .incoming
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            in_places.sort();
            let mut out_places: Vec<String> = node
                .outgoing
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            out_places.sort();

            match direction {
                GatewayDirection::Diverging => {
                    // AND-split: consumes from incoming (or join if multiple), produces into ALL outgoing
                    net.add_transition(
                        format!("tau_and_split_{}", node.id),
                        None,
                        in_places,
                        out_places,
                    );
                }
                GatewayDirection::Converging => {
                    // AND-join: consumes from ALL incoming, produces into outgoing
                    net.add_transition(
                        format!("tau_and_join_{}", node.id),
                        None,
                        in_places,
                        out_places,
                    );
                }
                GatewayDirection::Unspecified => {
                    if node.incoming.len() > 1 && node.outgoing.len() <= 1 {
                        net.add_transition(
                            format!("tau_and_join_{}", node.id),
                            None,
                            in_places,
                            out_places,
                        );
                    } else {
                        net.add_transition(
                            format!("tau_and_split_{}", node.id),
                            None,
                            in_places,
                            out_places,
                        );
                    }
                }
            }
        }
    }

    // 6. Exclusive Gateways (XOR)
    for node_id in &sorted_node_ids {
        let node = &model.nodes[*node_id];
        if let BpmnNodeType::ExclusiveGateway { direction } = &node.node_type {
            let mut in_places: Vec<String> = node
                .incoming
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            in_places.sort();
            let mut out_places: Vec<String> = node
                .outgoing
                .iter()
                .map(|f| format!("p_flow_{}", f))
                .collect();
            out_places.sort();

            match direction {
                GatewayDirection::Diverging => {
                    // XOR-split: for each outgoing flow, a silent transition branching from incoming
                    for (i, out_p) in out_places.iter().enumerate() {
                        net.add_transition(
                            format!("tau_xor_split_{}_{}", node.id, i),
                            None,
                            in_places.clone(),
                            vec![out_p.clone()],
                        );
                    }
                }
                GatewayDirection::Converging => {
                    // XOR-join: for each incoming flow, a silent transition merging into outgoing
                    for (i, in_p) in in_places.iter().enumerate() {
                        net.add_transition(
                            format!("tau_xor_join_{}_{}", node.id, i),
                            None,
                            vec![in_p.clone()],
                            out_places.clone(),
                        );
                    }
                }
                GatewayDirection::Unspecified => {
                    if node.incoming.len() > 1 && node.outgoing.len() <= 1 {
                        for (i, in_p) in in_places.iter().enumerate() {
                            net.add_transition(
                                format!("tau_xor_join_{}_{}", node.id, i),
                                None,
                                vec![in_p.clone()],
                                out_places.clone(),
                            );
                        }
                    } else {
                        for (i, out_p) in out_places.iter().enumerate() {
                            net.add_transition(
                                format!("tau_xor_split_{}_{}", node.id, i),
                                None,
                                in_places.clone(),
                                vec![out_p.clone()],
                            );
                        }
                    }
                }
            }
        }
    }

    Ok(net)
}

/// Converts a linear Golden Variant activity sequence into a canonical WorkFlow Net
pub fn build_workflow_net_from_variant(variant_activities: &[String]) -> WorkFlowNet {
    let source_place = "p_0".to_string();
    let sink_place = format!("p_{}", variant_activities.len());
    let mut net = WorkFlowNet::new(source_place.clone(), sink_place.clone());

    if variant_activities.is_empty() {
        return net;
    }

    for (i, act) in variant_activities.iter().enumerate() {
        let p_in = format!("p_{}", i);
        let p_out = format!("p_{}", i + 1);

        if i > 0 {
            net.add_place(p_in.clone(), Some(format!("Step {}", i)));
        }

        net.add_transition(
            format!("t_step_{}_{}", i, act),
            Some(act.clone()),
            vec![p_in],
            vec![p_out],
        );
    }

    net
}

/// Extracts concurrent activity pairs (A || B) enclosed within parallel AND-gateways
pub fn extract_concurrency_matrix(model: &BpmnModel) -> Vec<ConcurrencyPair> {
    let mut pairs: HashSet<ConcurrencyPair> = HashSet::new();

    for node in model.nodes.values() {
        if let BpmnNodeType::ParallelGateway { direction } = &node.node_type {
            let is_split = match direction {
                GatewayDirection::Diverging => true,
                GatewayDirection::Unspecified => node.incoming.len() <= 1 && node.outgoing.len() > 1,
                _ => false,
            };

            if !is_split || node.outgoing.len() < 2 {
                continue;
            }

            // For each outgoing sequence flow branch, collect all reachable tasks before reaching a join
            let mut branch_tasks: Vec<HashSet<String>> = Vec::new();

            for flow_id in &node.outgoing {
                let mut tasks_in_branch: HashSet<String> = HashSet::new();
                let mut visited_nodes: HashSet<String> = HashSet::new();
                let mut queue: VecDeque<String> = VecDeque::new();

                if let Some(flow) = model.flows.get(flow_id) {
                    queue.push_back(flow.target_ref.clone());
                }

                while let Some(curr_node_id) = queue.pop_front() {
                    if !visited_nodes.insert(curr_node_id.clone()) {
                        continue;
                    }

                    if let Some(curr_node) = model.nodes.get(&curr_node_id) {
                        match &curr_node.node_type {
                            BpmnNodeType::Task { .. } => {
                                tasks_in_branch.insert(curr_node.name.clone());
                                // Continue along outgoing flows
                                for out_flow_id in &curr_node.outgoing {
                                    if let Some(out_flow) = model.flows.get(out_flow_id) {
                                        queue.push_back(out_flow.target_ref.clone());
                                    }
                                }
                            }
                            BpmnNodeType::ParallelGateway { direction: dir } => {
                                let is_join = match dir {
                                    GatewayDirection::Converging => true,
                                    GatewayDirection::Unspecified => curr_node.incoming.len() > 1,
                                    _ => false,
                                };
                                // Stop traversing forward if we reached an AND-join
                                if !is_join {
                                    for out_flow_id in &curr_node.outgoing {
                                        if let Some(out_flow) = model.flows.get(out_flow_id) {
                                            queue.push_back(out_flow.target_ref.clone());
                                        }
                                    }
                                }
                            }
                            BpmnNodeType::ExclusiveGateway { .. }
                            | BpmnNodeType::IntermediateEvent => {
                                for out_flow_id in &curr_node.outgoing {
                                    if let Some(out_flow) = model.flows.get(out_flow_id) {
                                        queue.push_back(out_flow.target_ref.clone());
                                    }
                                }
                            }
                            BpmnNodeType::StartEvent => {}
                            BpmnNodeType::EndEvent => {}
                        }
                    }
                }

                branch_tasks.push(tasks_in_branch);
            }

            // Create pairwise combinations across distinct branches
            for i in 0..branch_tasks.len() {
                for j in (i + 1)..branch_tasks.len() {
                    for act_a in &branch_tasks[i] {
                        for act_b in &branch_tasks[j] {
                            if act_a != act_b {
                                let (first, second) = if act_a < act_b {
                                    (act_a.clone(), act_b.clone())
                                } else {
                                    (act_b.clone(), act_a.clone())
                                };
                                pairs.insert(ConcurrencyPair {
                                    activity_a: first,
                                    activity_b: second,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    let mut result: Vec<ConcurrencyPair> = pairs.into_iter().collect();
    result.sort_by(|a, b| {
        a.activity_a
            .cmp(&b.activity_a)
            .then_with(|| a.activity_b.cmp(&b.activity_b))
    });
    result
}

/// Greedily fires conflict-free silent transitions (AND-splits, AND-joins, Start)
fn fire_confluent_silent_transitions(
    marking: &mut HashMap<String, usize>,
    net: &WorkFlowNet,
    produced: &mut usize,
    consumed: &mut usize,
) -> bool {
    let mut any_fired = false;
    let mut loop_count = 0;
    const MAX_LOOPS: usize = 1000;

    loop {
        loop_count += 1;
        if loop_count > MAX_LOOPS {
            break;
        }

        let mut fired_in_pass = false;

        for (t_id, t) in &net.transitions {
            if !t.is_silent {
                continue;
            }
            // tau_end transitions are deferred until trace replay completes
            if t_id.starts_with("tau_end_") {
                continue;
            }
            // XOR splits are choice points directed by subsequent activity reachability
            if t_id.starts_with("tau_xor_split_") {
                continue;
            }

            // Check if enabled (all preset places have >= 1 token)
            let is_enabled = !t.preset.is_empty()
                && t.preset
                    .iter()
                    .all(|p| marking.get(p).copied().unwrap_or(0) >= 1);

            if is_enabled {
                for p in &t.preset {
                    let count = marking.entry(p.clone()).or_insert(0);
                    if *count > 0 {
                        *count -= 1;
                        *consumed += 1;
                    }
                }
                for p in &t.postset {
                    *marking.entry(p.clone()).or_insert(0) += 1;
                    *produced += 1;
                }
                fired_in_pass = true;
                any_fired = true;
                break; // Restart scan with updated marking
            }
        }

        if !fired_in_pass {
            break;
        }
    }

    any_fired
}

/// Calculates the shortest silent-path distance (number of intermediate silent transitions)
/// from `from_place` to a transition labeled with `target_activity` (or `net.sink_place` when `target_activity` is `None`).
/// Traversal strictly terminates at visible transitions (does NOT traverse through intermediate tasks).
fn activity_reachability_distance(
    net: &WorkFlowNet,
    from_place: &str,
    target_activity: Option<&str>,
) -> Option<usize> {
    let mut visited_places: HashSet<String> = HashSet::new();
    let mut queue: VecDeque<(String, usize)> = VecDeque::new();
    queue.push_back((from_place.to_string(), 0));

    while let Some((curr_place, dist)) = queue.pop_front() {
        if !visited_places.insert(curr_place.clone()) {
            continue;
        }

        if target_activity.is_none() && curr_place == net.sink_place {
            return Some(dist);
        }

        for t in net.transitions.values() {
            if t.preset.contains(&curr_place) {
                if let Some(ref label) = t.label {
                    if target_activity == Some(label.as_str()) {
                        return Some(dist);
                    }
                    // Visible activity with a different label:
                    // STRICTLY STOP BFS traversal. Do not enqueue postset places!
                } else if t.is_silent {
                    // Silent transition (AND split/join, XOR join, cascaded XOR split, tau_end):
                    // Advance token along silent path with distance increment.
                    for out_p in &t.postset {
                        if target_activity.is_none() && out_p == &net.sink_place {
                            return Some(dist + 1);
                        }
                        if !visited_places.contains(out_p) {
                            queue.push_back((out_p.clone(), dist + 1));
                        }
                    }
                }
            }
        }
    }

    None
}

/// Convenience wrapper for boolean reachability via silent paths
#[allow(dead_code)]
fn is_activity_reachable(
    net: &WorkFlowNet,
    from_place: &str,
    target_activity: &str,
) -> bool {
    activity_reachability_distance(net, from_place, Some(target_activity)).is_some()
}

/// Attempts to fire XOR-splits directed towards an upcoming target activity (or terminal sink when `target_activity` is `None`).
/// Prioritizes transitions with shortest silent distance to target_activity (immediate enablement),
/// breaking ties deterministically by transition ID.
fn fire_directed_xor_splits(
    marking: &mut HashMap<String, usize>,
    net: &WorkFlowNet,
    target_activity: Option<&str>,
    produced: &mut usize,
    consumed: &mut usize,
) -> bool {
    let mut candidates: Vec<(usize, String, &Transition)> = Vec::new();

    for (t_id, t) in &net.transitions {
        if !t.is_silent || !t_id.starts_with("tau_xor_split_") {
            continue;
        }

        let is_enabled = !t.preset.is_empty()
            && t.preset
                .iter()
                .all(|p| marking.get(p).copied().unwrap_or(0) >= 1);

        if is_enabled {
            // Find minimum silent distance across all postset places to target_activity
            let min_dist = t
                .postset
                .iter()
                .filter_map(|p| activity_reachability_distance(net, p, target_activity))
                .min();

            if let Some(dist) = min_dist {
                candidates.push((dist, t_id.clone(), t));
            }
        }
    }

    if candidates.is_empty() {
        return false;
    }

    // Sort: primary key = minimum distance ascending (immediate enablement dist=0 first),
    //       secondary key = transition ID lexicographical (deterministic tie-breaking)
    candidates.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(&b.1)));

    let (_, _, best_t) = candidates[0];

    for p in &best_t.preset {
        let count = marking.entry(p.clone()).or_insert(0);
        if *count > 0 {
            *count -= 1;
            *consumed += 1;
        }
    }
    for p in &best_t.postset {
        *marking.entry(p.clone()).or_insert(0) += 1;
        *produced += 1;
    }

    true
}

/// Rozinat & van der Aalst (2008) token-based replay of an individual case trace against a Petri Net
pub fn replay_trace_against_petri_net(
    trace: &[&str],
    net: &WorkFlowNet,
    case_id: &str,
) -> (BpmnCaseReplayRecord, Vec<(String, String)>) {
    let mut marking: HashMap<String, usize> = HashMap::new();
    marking.insert(net.source_place.clone(), 1);

    let mut produced = 1;
    let mut consumed = 0;
    let mut missing = 0;
    let mut deviations: Vec<BpmnDeviationDetail> = Vec::new();
    let mut deviating_transitions: Vec<(String, String)> = Vec::new();

    // Fire initial silent transitions
    fire_confluent_silent_transitions(&mut marking, net, &mut produced, &mut consumed);

    for (idx, &act) in trace.iter().enumerate() {
        // Fire directed XOR splits if needed to reach target activity (bounded loop for cascaded splits)
        let mut xor_loops = 0;
        while fire_directed_xor_splits(&mut marking, net, Some(act), &mut produced, &mut consumed)
            && xor_loops < 50
        {
            fire_confluent_silent_transitions(&mut marking, net, &mut produced, &mut consumed);
            xor_loops += 1;
        }

        // Find candidate visible transitions matching this activity
        let matching_transitions: Vec<&Transition> = net
            .transitions
            .values()
            .filter(|t| !t.is_silent && t.label.as_deref() == Some(act))
            .collect();

        if matching_transitions.is_empty() {
            // Unmapped activity deviation
            missing += 1;
            consumed += 1;
            deviations.push(BpmnDeviationDetail {
                r#type: "unmapped_activity".to_string(),
                activity: Some(act.to_string()),
                description: format!(
                    "Activity '{}' is not defined in the reference process model",
                    act
                ),
            });

            if idx > 0 {
                deviating_transitions.push((trace[idx - 1].to_string(), act.to_string()));
            }
            continue;
        }

        // Choose the transition that is already enabled or has the highest number of marked input places
        let best_transition = matching_transitions
            .iter()
            .max_by_key(|t| {
                t.preset
                    .iter()
                    .filter(|p| marking.get(*p).copied().unwrap_or(0) >= 1)
                    .count()
            })
            .copied()
            .unwrap_or(matching_transitions[0]);

        let mut step_had_missing = false;

        // Consume from preset places (synthesize missing tokens on underflow)
        for p in &best_transition.preset {
            let count = marking.entry(p.clone()).or_insert(0);
            if *count > 0 {
                *count -= 1;
                consumed += 1;
            } else {
                missing += 1;
                consumed += 1;
                step_had_missing = true;
                deviations.push(BpmnDeviationDetail {
                    r#type: "missing_token".to_string(),
                    activity: Some(act.to_string()),
                    description: format!(
                        "Missing token at place '{}' prior to executing activity '{}'",
                        p, act
                    ),
                });
            }
        }

        // Produce into postset places
        for p in &best_transition.postset {
            *marking.entry(p.clone()).or_insert(0) += 1;
            produced += 1;
        }

        if step_had_missing && idx > 0 {
            deviating_transitions.push((trace[idx - 1].to_string(), act.to_string()));
        }

        // Propagate newly produced tokens through silent transitions
        fire_confluent_silent_transitions(&mut marking, net, &mut produced, &mut consumed);
    }

    // Trace complete: fire remaining confluent transitions & tau_end transitions
    let fire_end_events =
        |marking: &mut HashMap<String, usize>, produced: &mut usize, consumed: &mut usize| {
            for (t_id, t) in &net.transitions {
                if t_id.starts_with("tau_end_") {
                    let is_enabled = !t.preset.is_empty()
                        && t.preset
                            .iter()
                            .all(|p| marking.get(p).copied().unwrap_or(0) >= 1);
                    if is_enabled {
                        for p in &t.preset {
                            let count = marking.entry(p.clone()).or_insert(0);
                            if *count > 0 {
                                *count -= 1;
                                *consumed += 1;
                            }
                        }
                        for p in &t.postset {
                            *marking.entry(p.clone()).or_insert(0) += 1;
                            *produced += 1;
                        }
                    }
                }
            }
        };

    fire_confluent_silent_transitions(&mut marking, net, &mut produced, &mut consumed);
    fire_end_events(&mut marking, &mut produced, &mut consumed);

    let mut end_xor_loops = 0;
    while marking.get(&net.sink_place).copied().unwrap_or(0) == 0
        && fire_directed_xor_splits(&mut marking, net, None, &mut produced, &mut consumed)
        && end_xor_loops < 50
    {
        fire_confluent_silent_transitions(&mut marking, net, &mut produced, &mut consumed);
        fire_end_events(&mut marking, &mut produced, &mut consumed);
        end_xor_loops += 1;
    }

    // Final check at p_end sink place
    let sink_count = marking.entry(net.sink_place.clone()).or_insert(0);
    if *sink_count > 0 {
        *sink_count -= 1;
        consumed += 1;
    } else {
        missing += 1;
        consumed += 1;
        deviations.push(BpmnDeviationDetail {
            r#type: "missing_token".to_string(),
            activity: None,
            description: "Process ended prematurely without reaching the terminal sink place"
                .to_string(),
        });
    }

    // Count remaining unconsumed tokens across all places
    let mut remaining = 0;
    for (&ref _p, &cnt) in &marking {
        remaining += cnt;
    }

    if remaining > 0 {
        deviations.push(BpmnDeviationDetail {
            r#type: "remaining_token".to_string(),
            activity: None,
            description: format!(
                "{} unconsumed token(s) remained stranded in the process model",
                remaining
            ),
        });
    }

    // Trace Fitness: f(sigma) = 0.5 * (1 - m/c) + 0.5 * (1 - r/p)
    let f_c = if consumed == 0 {
        0.0
    } else {
        missing as f64 / consumed as f64
    };
    let f_p = if produced == 0 {
        0.0
    } else {
        remaining as f64 / produced as f64
    };
    let raw_fitness = 0.5 * (1.0 - f_c) + 0.5 * (1.0 - f_p);
    let fitness = if !raw_fitness.is_finite() {
        1.0
    } else {
        raw_fitness.clamp(0.0, 1.0)
    };
    let fitness_score = (fitness * 1000.0).round() / 10.0;
    let is_compliant = missing == 0 && remaining == 0 && deviations.is_empty();

    let record = BpmnCaseReplayRecord {
        case_id: case_id.to_string(),
        is_compliant,
        fitness,
        fitness_score,
        produced_tokens: produced,
        consumed_tokens: consumed,
        missing_tokens: missing,
        remaining_tokens: remaining,
        deviations,
    };

    (record, deviating_transitions)
}

/// Evaluates BPMN XML conformance across an event log
pub fn evaluate_bpmn_conformance(
    events: &[EventRecord],
    bpmn_xml: &str,
) -> Result<BpmnReplayResult, String> {
    let model = parse_bpmn_xml(bpmn_xml)?;
    let net = build_workflow_net_from_bpmn(&model)?;
    let concurrency_pairs = extract_concurrency_matrix(&model);

    replay_event_log(
        events,
        &net,
        "bpmn",
        &model.process_name,
        concurrency_pairs,
    )
}

/// Evaluates Golden Variant conformance across an event log
pub fn evaluate_golden_variant_conformance(
    events: &[EventRecord],
    variant_activities: &[String],
) -> Result<BpmnReplayResult, String> {
    let net = build_workflow_net_from_variant(variant_activities);
    let ref_name = format!("Golden Variant ({} steps)", variant_activities.len());

    replay_event_log(
        events,
        &net,
        "golden_variant",
        &ref_name,
        Vec::new(),
    )
}

/// Internal runner executing replay across sorted case traces in an event log
fn replay_event_log(
    events: &[EventRecord],
    net: &WorkFlowNet,
    reference_type: &str,
    reference_name: &str,
    concurrency_pairs: Vec<ConcurrencyPair>,
) -> Result<BpmnReplayResult, String> {
    // 1. Group events by case preserving encounter order
    let mut case_order: Vec<String> = Vec::new();
    let mut case_map: HashMap<String, Vec<&EventRecord>> = HashMap::new();

    for ev in events {
        if !case_map.contains_key(&ev.case_id) {
            case_order.push(ev.case_id.clone());
        }
        case_map.entry(ev.case_id.clone()).or_default().push(ev);
    }

    // 2. Stable chronological sort per case
    for ev_list in case_map.values_mut() {
        ev_list.sort_by(|a, b| a.timestamp.cmp(&b.timestamp));
    }

    let total_cases = case_order.len();
    if total_cases == 0 {
        return Ok(BpmnReplayResult {
            reference_type: reference_type.to_string(),
            reference_name: reference_name.to_string(),
            overall_fitness: 1.0,
            overall_fitness_score: 100.0,
            total_cases: 0,
            compliant_cases: 0,
            non_compliant_cases: 0,
            total_produced_tokens: 0,
            total_consumed_tokens: 0,
            total_missing_tokens: 0,
            total_remaining_tokens: 0,
            deviating_edges: Vec::new(),
            concurrency_pairs,
            case_records: Vec::new(),
        });
    }

    let mut case_records: Vec<BpmnCaseReplayRecord> = Vec::with_capacity(total_cases);
    let mut total_produced = 0;
    let mut total_consumed = 0;
    let mut total_missing = 0;
    let mut total_remaining = 0;
    let mut compliant_count = 0;

    // Track deviations: map (source, target) -> (case_count, sample_case_ids)
    let mut deviation_map: HashMap<(String, String), (usize, Vec<String>)> = HashMap::new();

    for case_id in &case_order {
        let case_events = &case_map[case_id];
        let trace: Vec<&str> = case_events.iter().map(|e| e.activity.trim()).collect();

        let (record, deviating_edges) =
            replay_trace_against_petri_net(&trace, net, case_id);

        total_produced += record.produced_tokens;
        total_consumed += record.consumed_tokens;
        total_missing += record.missing_tokens;
        total_remaining += record.remaining_tokens;

        if record.is_compliant {
            compliant_count += 1;
        }

        // Deduplicate transitions for this case
        let mut case_transitions: HashSet<(String, String)> = HashSet::new();
        for edge in deviating_edges {
            if case_transitions.insert(edge.clone()) {
                let entry = deviation_map
                    .entry(edge)
                    .or_insert_with(|| (0, Vec::new()));
                entry.0 += 1;
                if entry.1.len() < 5 {
                    entry.1.push(case_id.clone());
                }
            }
        }

        case_records.push(record);
    }

    // Global Fitness: F = 0.5 * (1 - sum m / sum c) + 0.5 * (1 - sum r / sum p)
    let f_c = if total_consumed == 0 {
        0.0
    } else {
        total_missing as f64 / total_consumed as f64
    };
    let f_p = if total_produced == 0 {
        0.0
    } else {
        total_remaining as f64 / total_produced as f64
    };
    let raw_overall = 0.5 * (1.0 - f_c) + 0.5 * (1.0 - f_p);
    let overall_fitness = if !raw_overall.is_finite() {
        1.0
    } else {
        raw_overall.clamp(0.0, 1.0)
    };
    let overall_fitness_score = (overall_fitness * 1000.0).round() / 10.0;

    let mut deviating_edges: Vec<StructuralDeviationEdge> = deviation_map
        .into_iter()
        .map(|((source, target), (case_count, sample_case_ids))| StructuralDeviationEdge {
            source,
            target,
            case_count,
            sample_case_ids,
        })
        .collect();
    deviating_edges.sort_by(|a, b| b.case_count.cmp(&a.case_count));

    Ok(BpmnReplayResult {
        reference_type: reference_type.to_string(),
        reference_name: reference_name.to_string(),
        overall_fitness,
        overall_fitness_score,
        total_cases,
        compliant_cases: compliant_count,
        non_compliant_cases: total_cases - compliant_count,
        total_produced_tokens: total_produced,
        total_consumed_tokens: total_consumed,
        total_missing_tokens: total_missing,
        total_remaining_tokens: total_remaining,
        deviating_edges,
        concurrency_pairs,
        case_records,
    })
}

/// Parses a BPMN 2.0 XML string and generates a structural model summary
pub fn parse_bpmn_model(bpmn_xml: &str) -> Result<BpmnParseResult, String> {
    let model = parse_bpmn_xml(bpmn_xml)?;
    let net = build_workflow_net_from_bpmn(&model)?;
    let concurrency_pairs = extract_concurrency_matrix(&model);

    let mut tasks: Vec<String> = Vec::new();
    let mut gateways: Vec<BpmnGatewayInfo> = Vec::new();

    for node in model.nodes.values() {
        match &node.node_type {
            BpmnNodeType::Task { .. } => {
                tasks.push(node.name.clone());
            }
            BpmnNodeType::ParallelGateway { direction } => {
                let dir_str = match direction {
                    GatewayDirection::Diverging => "split",
                    GatewayDirection::Converging => "join",
                    GatewayDirection::Unspecified => "unspecified",
                };
                gateways.push(BpmnGatewayInfo {
                    id: node.id.clone(),
                    name: node.name.clone(),
                    gateway_type: "parallel".to_string(),
                    direction: dir_str.to_string(),
                    incoming_count: node.incoming.len(),
                    outgoing_count: node.outgoing.len(),
                });
            }
            BpmnNodeType::ExclusiveGateway { direction } => {
                let dir_str = match direction {
                    GatewayDirection::Diverging => "split",
                    GatewayDirection::Converging => "join",
                    GatewayDirection::Unspecified => "unspecified",
                };
                gateways.push(BpmnGatewayInfo {
                    id: node.id.clone(),
                    name: node.name.clone(),
                    gateway_type: "exclusive".to_string(),
                    direction: dir_str.to_string(),
                    incoming_count: node.incoming.len(),
                    outgoing_count: node.outgoing.len(),
                });
            }
            _ => {}
        }
    }

    tasks.sort();
    tasks.dedup();
    gateways.sort_by(|a, b| a.id.cmp(&b.id));

    Ok(BpmnParseResult {
        process_id: model.process_id,
        process_name: model.process_name,
        tasks,
        gateways,
        sequence_flows_count: model.flows.len(),
        places_count: net.places.len(),
        transitions_count: net.transitions.len(),
        concurrency_pairs,
    })
}
