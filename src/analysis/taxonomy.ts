import type { InterventionSuggestion, KnownDepartment, Symptom } from '../domain/contracts.ts';

interface IssueDefinition {
  department: KnownDepartment;
  label: [english: string, hindi: string];
  phrases: string[];
  denials: string[];
  mechanism: string;
  alternative: string;
  action: InterventionSuggestion;
}

export const departmentLabels = {
  water: ['Water supply', 'जल आपूर्ति'], electricity: ['Electricity', 'बिजली'],
  roads: ['Roads', 'सड़क'], sanitation: ['Sanitation', 'स्वच्छता'], unknown: ['Unassigned', 'अनिर्धारित']
} as const;

export const departmentTerms: Record<KnownDepartment, string[]> = {
  water: ['water supply', 'drinking water', 'tap water', 'water main', 'tap', 'taps', 'pipeline', 'नल', 'पेयजल', 'जलापूर्ति', 'पानी की सप्लाई', 'पानी की लाइन'],
  electricity: ['electricity', 'power supply', 'transformer', 'voltage', 'feeder', 'बिजली', 'विद्युत', 'वोल्टेज', 'ट्रांसफार्मर'],
  roads: ['road', 'roads', 'asphalt', 'pavement', 'सड़क', 'सड़क', 'डामर'],
  sanitation: ['refuse', 'sanitation', 'garbage', 'waste collection', 'drain', 'drains', 'कचरा', 'कूड़ा', 'नाली', 'नाला']
};
export const detailTerms: Record<string, string[]> = {
  morning: ['morning', 'dawn', 'सुबह', 'सवेरे'],
  evening: ['evening', 'शाम', 'संध्या'],
  market: ['market', 'bazaar', 'बाजार', 'बाज़ार', 'मंडी'],
  school: ['school', 'स्कूल', 'विद्यालय'],
  junction: ['junction', 'crossing', 'चौराहा', 'चौराहे'],
  rain: ['after rain', 'after the rain', 'बारिश के बाद', 'बरसात के बाद'],
  busStop: ['bus stop', 'bus stand', 'बस स्टॉप', 'बस अड्डे', 'बस स्टैंड'],
  clinic: ['clinic', 'hospital', 'स्वास्थ्य केंद्र', 'अस्पताल'],
  overheadTank: ['overhead tank', 'पानी की टंकी']
};

export const issues: Record<Symptom, IssueDefinition> = {
  'low-pressure': {
    department: 'water', label: ['Low tap pressure', 'नल में कम दबाव'],
    phrases: ['low pressure', 'weak pressure', 'thin trickle', 'taps barely flow', 'दबाव कम', 'दबाव बहुत कम', 'कम दबाव', 'प्रेशर कम', 'धार धीमी', 'पतली धार'],
    denials: ['no low pressure', 'pressure is normal', 'pressure is not low', 'दबाव कम नहीं', 'कम दबाव नहीं'],
    mechanism: 'The distribution schedule or a restriction in the supply line may be limiting flow.',
    alternative: 'An individual tap fitting could also restrict flow.',
    action: { ownerRole: 'Water operations team', task: 'Compare pressure readings at nearby public taps during the reported supply period.', measure: 'Record timed readings at the inspected taps and check the next supply cycle.' }
  },
  'supply-interruption': {
    department: 'water', label: ['Interrupted water supply', 'जल आपूर्ति बाधित'],
    phrases: ['no water', 'dry taps', 'taps stayed dry', 'tap is dry', 'water supply stopped', 'supply did not arrive', 'पानी नहीं आया', 'पानी नहीं आ रहा', 'नल सूखा', 'नल सूखे', 'जलापूर्ति बंद', 'पानी बंद'],
    denials: ['no water shortage', 'no water interruption', 'no water supply problem', 'पानी बंद नहीं', 'जलापूर्ति बंद नहीं'],
    mechanism: 'A missed supply cycle may explain the interruptions.',
    alternative: 'Separate local outages could produce similar reports.',
    action: { ownerRole: 'Water operations team', task: 'Compare the reported dates with the supply roster and delivery log.', measure: 'Verify delivery during the next scheduled cycle at the reported sites.' }
  },
  'pipe-leak': {
    department: 'water', label: ['Leaking water line', 'पानी की लाइन में रिसाव'],
    phrases: ['pipe leak', 'pipe is leaking', 'leaking pipe', 'water main is leaking', 'burst pipe', 'pipe burst', 'पाइप फटा', 'पाइप से पानी बह', 'पाइप में रिसाव', 'लाइन से रिसाव', 'लाइन में रिसाव'],
    denials: ['no pipe leak', 'pipe is not leaking', 'रिसाव नहीं', 'पाइप फटा नहीं'],
    mechanism: 'A damaged joint may be allowing water to escape.',
    alternative: 'Water on the surface could originate from a different line.',
    action: { ownerRole: 'Water maintenance team', task: 'Trace the observed water to its source and inspect the nearest joints.', measure: 'Log the source inspection and a follow-up observation after the next supply cycle.' }
  },
  'discolored-water': {
    department: 'water', label: ['Discolored water', 'मटमैला पानी'],
    phrases: ['brown water', 'dirty water', 'muddy water', 'cloudy water', 'discolored water', 'water looks brown', 'गंदा पानी', 'पानी गंदा', 'मटमैला', 'पीला पानी'],
    denials: ['no dirty water', 'no brown water', 'पानी गंदा नहीं', 'मटमैला नहीं'],
    mechanism: 'Sediment entering the distribution line may explain the appearance.',
    alternative: 'A local storage tank could also affect the appearance.',
    action: { ownerRole: 'Water quality team', task: 'Compare samples from the reported outlet and its upstream supply point.', measure: 'Record the sampling points, findings and follow-up inspection.' }
  },
  'power-outage': {
    department: 'electricity', label: ['Power interruptions', 'बिजली कटौती'],
    phrases: ['power cut', 'power cuts', 'power outage', 'power failure', 'blackout', 'no electricity', 'electricity went off', 'बिजली गुल', 'बिजली कटौती', 'बिजली नहीं', 'बिजली बंद', 'विद्युत आपूर्ति बंद'],
    denials: ['no power cut', 'no power cuts', 'no power outage', 'no blackout', 'बिजली गुल नहीं', 'कटौती नहीं', 'बिजली बंद नहीं'],
    mechanism: 'A recurring interruption on a distribution feeder may explain the outages.',
    alternative: 'Planned maintenance or separate local faults could produce the same pattern.',
    action: { ownerRole: 'Electricity operations team', task: 'Compare reported periods with feeder interruption and maintenance logs.', measure: 'Record which reported periods match logged events and monitor the next period.' }
  },
  'voltage-fluctuation': {
    department: 'electricity', label: ['Unstable voltage', 'वोल्टेज में उतार-चढ़ाव'],
    phrases: ['low voltage', 'unstable voltage', 'voltage fluctuates', 'voltage fluctuation', 'voltage drops', 'lights flicker', 'वोल्टेज कम', 'वोल्टेज घटता', 'वोल्टेज में उतार', 'बत्ती टिमटिमाती'],
    denials: ['no low voltage', 'voltage is stable', 'वोल्टेज कम नहीं'],
    mechanism: 'Variation on the distribution circuit may explain the reported changes.',
    alternative: 'A fault in a single building could produce similar symptoms.',
    action: { ownerRole: 'Electricity maintenance team', task: 'Arrange a qualified circuit-level voltage check during the reported period.', measure: 'Compare recorded readings across the inspected supply points.' }
  },
  potholes: {
    department: 'roads', label: ['Potholes', 'सड़क पर गड्ढे'],
    phrases: ['pothole', 'potholes', 'गड्ढा', 'गड्ढे', 'गड्ढों'],
    denials: ['no pothole', 'no potholes', 'गड्ढे नहीं', 'गड्ढा नहीं'],
    mechanism: 'Repeated surface failure may indicate that an earlier patch or drainage repair needs inspection.',
    alternative: 'Reports in the district could describe separate damaged stretches.',
    action: { ownerRole: 'Road maintenance team', task: 'Inspect the reported stretches and compare patch history and drainage.', measure: 'Record inspected stretches and revisit repaired surfaces after rainfall.' }
  },
  'broken-surface': {
    department: 'roads', label: ['Damaged road surface', 'क्षतिग्रस्त सड़क'],
    phrases: ['broken road', 'cracked road', 'crumbling asphalt', 'road surface crumbles', 'road surface is broken', 'डामर उखड़', 'सड़क टूटी', 'सड़क उखड़ी'],
    denials: ['no broken road', 'सड़क टूटी नहीं'],
    mechanism: 'Surface drainage or wear may be contributing to repeated damage.',
    alternative: 'Different stretches may be deteriorating independently.',
    action: { ownerRole: 'Road maintenance team', task: 'Inspect surface condition and compare it with recent works records.', measure: 'Record verified defects and follow-up inspection dates.' }
  },
  'missed-collection': {
    department: 'sanitation', label: ['Missed waste collection', 'कचरा संग्रहण छूटा'],
    phrases: ['missed collection', 'waste collection', 'garbage collection', 'garbage not collected', 'uncollected waste', 'bins overflow', 'bins are overflowing', 'कचरा गाड़ी', 'कूड़ा नहीं उठा', 'कचरा नहीं उठा', 'कूड़ा नहीं उठाया', 'कचरा नहीं उठाया'],
    denials: ['no missed collection', 'collection is on time', 'collection is regular', 'कचरा गाड़ी समय पर आई', 'कचरा गाड़ी रोज आती'],
    mechanism: 'Collection coverage or vehicle scheduling may be leaving gaps.',
    alternative: 'Unusually high waste volume could fill bins between regular collections.',
    action: { ownerRole: 'Sanitation operations team', task: 'Check route logs and bin condition against the reported dates.', measure: 'Verify pickup and remaining waste after the next scheduled collection.' }
  },
  'blocked-drain': {
    department: 'sanitation', label: ['Blocked drain', 'नाली जाम'],
    phrases: ['blocked drain', 'clogged drain', 'drain backs up', 'drain is blocked', 'नाली जाम', 'नाला जाम', 'नाली बंद', 'नाली चोक'],
    denials: ['no blocked drain', 'drain is not blocked', 'नाली जाम नहीं', 'नाली बंद नहीं'],
    mechanism: 'A restriction in the drain may be causing repeated backing up.',
    alternative: 'Runoff from nearby areas might exceed capacity during short rain events.',
    action: { ownerRole: 'Drainage maintenance team', task: 'Inspect the affected drains and record flow at the nearest outlet.', measure: 'Check flow after clearance and during the next comparable rain event.' }
  }
};
