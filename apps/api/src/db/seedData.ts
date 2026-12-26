export const SECTIONS: Record<string, { number: string; title: string; rev: string; prior?: string; sections: [string, string, string][] }> = {};
const doc = (number: string, title: string, rev: string, prior: string | undefined, sections: [string, string, string][]) => { SECTIONS[number] = { number, title, rev, prior, sections }; };

doc('MM-M180-32', 'Merrow 180 landing gear', '14', '13', [
  ['32-41-11', 'Main landing gear inspection', 'Make sure the aircraft is chocked and the landing gear locking pins are fitted. Clean the gear attachment points and examine them for cracks, corrosion and loose fasteners. Measure brake disc wear at three points and record the lowest value. Replace the brake pack if any value is below 3.5 units. Check the torque link pins for play and record the result.'],
  ['32-21-05', 'Nose gear steering check', 'Place the nose wheels on turning plates. Move the steering through its full range in both directions. Check that the movement is smooth and the wheels return to centre. Record the measured angles.'],
  ['32-61-02', 'Landing gear position indication test', 'Connect ground power and select the test page. Operate each position sensor in turn with the test target. Check that the flight deck indication agrees with the sensor. Record the result for each position.'],
]);
doc('MM-M180-25', 'Merrow 180 cabin and safety equipment', '8', '7', [
  ['25-62-01', 'Emergency lighting battery check', 'Select emergency lighting on. Check that every light comes on and stays bright for ten minutes. Replace any battery pack that does not meet the time. Return the system to armed.'],
  ['25-21-02', 'Passenger seat and belt inspection', 'Check that each seat is secure in its track. Examine belts and buckles for damage. Operate each recline and table. Label any seat that is not serviceable.'],
  ['25-31-01', 'Galley inspection', 'Check galley latches and secondary restraints. Examine drains for blockage. Check electrical connectors for signs of heat. Record any defect found.'],
  ['25-66-03', 'Life vest check', 'Check that one life vest is stowed at each seat. Check the expiry date on a ten percent sample. Replace any vest that is out of date or damaged.'],
  ['25-64-01', 'Portable extinguisher check', 'Check that each extinguisher is in its bracket. Check that the gauge is in the green band. Check the seal and expiry date. Record the serial numbers.'],
]);
doc('MM-M180-23', 'Merrow 180 communications', '11', undefined, [
  ['23-11-04', 'VHF antenna inspection', 'Examine the antenna and its seal for cracks and lifting. Check the bonding resistance. Clean the drain hole. Record the bonding value.'],
  ['23-71-01', 'Voice recorder functional test', 'Connect the test headset. Start the built-in test and wait for the pass light. Record a short test message and play it back. Record the result.'],
  ['23-81-02', 'Transponder functional test', 'Connect the ramp test set. Test each mode with the altitude encoder set to three values. Compare the test set reading with the flight deck. Record the readings.'],
]);
doc('MM-M180-24', 'Merrow 180 electrical power', '6', undefined, [
  ['24-31-03', 'Main battery capacity check', 'Remove the battery and move it to the workshop bench. Discharge it at the rated load and record the time. Recharge the battery fully. Refit it and check the terminal voltage.'],
  ['24-41-01', 'External power receptacle inspection', 'Make sure external power is disconnected. Examine the pins for burning and looseness. Check that the door latch closes fully. Apply power and check the indication.'],
  ['24-51-02', 'Avionics bay wiring inspection', 'Open the avionics bay access panel. Examine wiring looms for chafing and loose clamps. Clean the cooling filter. Close the panel and record any repairs.'],
]);
doc('MM-M180-12', 'Merrow 180 servicing', '19', '18', [
  ['12-13-01', 'Engine oil level check', 'Wait at least ten minutes after engine shutdown. Read the oil level at the sight glass. Add oil to the full mark if needed. Record the quantity added.'],
  ['12-12-02', 'Hydraulic reservoir level check', 'Make sure the system is depressurised. Read the reservoir level. Add fluid if the level is below the line. Record the quantity added.'],
]);
doc('MM-T70-61', 'Merrow T70 propellers', '9', '8', [
  ['61-11-01', 'Propeller blade inspection', 'Make sure the ignition is off and the propeller is tagged. Examine each blade for nicks, cracks and erosion. Measure any damage and compare it with the limits. Record the position of each repair.'],
  ['61-12-02', 'Propeller hub lubrication', 'Clean the grease fittings. Add grease until clean grease appears at the relief port. Remove surplus grease. Turn the propeller by hand and check for smooth movement.'],
  ['61-21-03', 'Propeller de-ice boot inspection', 'Examine each boot for cuts and lifting edges. Measure the resistance of each boot. Compare the readings between blades. Record the values.'],
  ['61-10-02', 'Spinner inspection', 'Remove the spinner. Examine the bulkhead and fastener holes for cracks. Refit the spinner. Tighten the fasteners in a cross pattern.'],
]);
doc('MM-T70-72', 'Merrow T70 engine', '12', undefined, [
  ['72-30-01', 'Engine borescope inspection', 'Open the inspection ports. Examine the compressor and turbine blades. Save an image of any damage. Close the ports with new seals.'],
  ['72-01-03', 'Engine mount bolt check', 'Remove the lower cowling. Check each mount bolt for movement. Check the torque of each bolt. Apply a new witness mark. Arrange an independent inspection.'],
  ['72-61-01', 'Engine oil filter replacement', 'Drain the filter housing. Remove the filter and examine it for metal particles. Fit a new filter and seal. Run the engine and check for leaks.'],
  ['72-05-02', 'Compressor wash', 'Connect the wash rig. Motor the engine and inject the wash fluid. Rinse with clean water. Run the engine to dry it.'],
]);
doc('MM-T70-27', 'Merrow T70 flight controls', '7', '6', [
  ['27-51-04', 'Flap track inspection', 'Extend the flaps fully and fit the safety collars. Clean the flap tracks. Examine the tracks and rollers for wear. Apply grease to the rollers.'],
  ['27-11-02', 'Aileron cable tension check', 'Let the aircraft reach a stable temperature. Measure cable tension at the marked point. Adjust the turnbuckle if needed. Fit new locking clips. Arrange an independent inspection.'],
  ['27-31-05', 'Elevator trim functional test', 'Run the trim through its full range. Check that the indicator agrees with the tab position. Check that the trim stops at each limit. Record the travel time.'],
  ['27-21-03', 'Rudder hinge inspection', 'Lock the rudder in the centre. Check each hinge for play. Examine the hinge bolts for security. Apply lubricant.'],
  ['27-33-01', 'Stall warning test', 'Fit the vane test tool. Move the vane slowly to the trigger point. Check that the warning operates. Record the vane angle.'],
  ['27-58-01', 'Flap position indicator test', 'Move the flaps to each position. Compare the indicator with the surface position. Record any difference. Adjust the transmitter if needed.'],
  ['27-30-02', 'Elevator hinge inspection', 'Check each elevator hinge for play. Examine the bearings for corrosion. Apply lubricant. Record the measured play.'],
]);
doc('MM-T70-32', 'Merrow T70 landing gear', '5', undefined, [
  ['32-41-02', 'Main gear tyre check', 'Measure the tyre pressure when the tyre is cold. Examine the tread and sidewalls for damage. Measure tread depth at three points. Replace the tyre if it is worn below the limit.'],
  ['32-12-01', 'Landing gear door inspection', 'Open the gear doors and fit the locks. Examine the hinges and rods for wear. Check the door seals. Remove the locks and check the door fit.'],
  ['32-21-01', 'Nose gear strut servicing', 'Clean the strut. Measure the strut extension. Add nitrogen if the extension is low. Check for fluid leaks.'],
]);
doc('PR-GEN-01', 'General maintenance practices', '3', undefined, [
  ['GEN-01', 'Independent inspection', 'Two qualified people must inspect the task separately. The second person must not have taken part in the work. Each person records their own result.'],
  ['GEN-02', 'Torque tool use', 'Check the calibration label before use. Set the tool to the value in the procedure. Apply the load smoothly. Record the tool number and value on the torque record.'],
  ['GEN-03', 'Tool control', 'Check tools out before the task. Account for every tool before closing a panel. Report a missing tool at once.'],
]);
export const PLANNING: Record<string, { title: string; type: string; rev: string; sections: [string, string, string][] }> = {
  'PL-001': { title: 'Winter hangar plan', type: 'Planning note', rev: '2', sections: [['1', 'Hangar space', 'Bay 2 at Eastmoor is reserved for landing gear work during the first two weeks. Bay 1 stays free for unplanned arrivals.'], ['2', 'Heating', 'Bay 3 heating is due for repair. Plan cable tension checks in Bay 1 until it is finished.'], ['3', 'Ground equipment', 'One set of turning plates is shared between Eastmoor and Calder Bay. Book it two days ahead.']] },
  'PL-002': { title: 'Shift cover forecast', type: 'Planning note', rev: '1', sections: [['1', 'Avionics cover', 'Avionics cover is thin on the late shift. Plan indication tests for the early shift where possible.'], ['2', 'Leave', 'Two mechanical technicians are on leave next month. Bring forward work that can move.']] },
  'PL-003': { title: 'Customer planning letter', type: 'Customer letter', rev: '1', sections: [['1', 'Availability', 'The customer asks for G-DM05 to be available by the end of next week. The date is a request and has not been agreed.'], ['2', 'Cabin work', 'The customer would like the cabin inspection combined with the next scheduled input.']] },
  'PL-004': { title: 'Fleet use notes', type: 'Planning note', rev: '4', sections: [['1', 'Average use', 'Merrow 180 use is expected to rise slightly over the next quarter. Review projected dates each week.'], ['2', 'Calder Bay', 'Short sectors at Calder Bay use cycles faster than hours. Watch cycle-limited tasks on the T70 fleet.']] },
};

export interface Job { title: string; doc: string; section: string; skill: string; hours: number; zone: string; forms: string[]; independent?: boolean; due?: ['fh' | 'fc' | 'days', number, string] }
const j = (title: string, d: string, section: string, skill: string, hours: number, zone: string, forms: string[] = [], due?: Job['due'], independent = false): Job => ({ title, doc: d, section, skill, hours, zone, forms, due, independent });
export const JOBS: Record<string, Job> = {
  attach: j('Main landing gear attachment inspection', 'MM-M180-32', '32-41-11', 'Mechanical', 3, 'Main gear bay', ['Inspection record'], ['fc', 600, 'programme'], true),
  brake: j('Brake wear check', 'MM-M180-32', '32-41-11', 'Mechanical', 1.5, 'Main wheels', ['Measurement sheet'], ['fc', 300, 'programme']),
  torque: j('Main gear torque link check', 'MM-M180-32', '32-41-11', 'Mechanical', 2, 'Main gear bay', ['Torque record'], ['fh', 750, 'bulletin']),
  steering: j('Nose gear steering check', 'MM-M180-32', '32-21-05', 'Mechanical', 1.5, 'Nose gear bay', ['Measurement sheet'], ['fh', 600, 'programme']),
  gearind: j('Landing gear position indication test', 'MM-M180-32', '32-61-02', 'Avionics', 1, 'Flight deck', ['Functional test record'], ['days', 180, 'programme']),
  elight: j('Emergency lighting battery check', 'MM-M180-25', '25-62-01', 'Cabin', 1, 'Cabin', ['Functional test record'], ['days', 90, 'programme']),
  vhf: j('VHF antenna inspection', 'MM-M180-23', '23-11-04', 'Avionics', 1.5, 'Upper fuselage', ['Inspection record'], ['days', 365, 'directive']),
  battery: j('Main battery capacity check', 'MM-M180-24', '24-31-03', 'Avionics', 3, 'Electrical bay', ['Functional test record'], ['days', 180, 'programme']),
  seat: j('Passenger seat and belt inspection', 'MM-M180-25', '25-21-02', 'Cabin', 2.5, 'Cabin'), galley: j('Galley inspection', 'MM-M180-25', '25-31-01', 'Cabin', 1, 'Forward galley'),
  vest: j('Life vest check', 'MM-M180-25', '25-66-03', 'Cabin', 1, 'Cabin', ['Inspection record']), exting: j('Portable extinguisher check', 'MM-M180-25', '25-64-01', 'Cabin', 0.5, 'Cabin', ['Inspection record']),
  oil: j('Engine oil level check', 'MM-M180-12', '12-13-01', 'Mechanical', 0.5, 'Engines'), hyd: j('Hydraulic reservoir level check', 'MM-M180-12', '12-12-02', 'Mechanical', 0.5, 'Main gear bay'),
  cvr: j('Voice recorder functional test', 'MM-M180-23', '23-71-01', 'Avionics', 1, 'Flight deck', ['Functional test record']), xpdr: j('Transponder functional test', 'MM-M180-23', '23-81-02', 'Avionics', 1.5, 'Flight deck', ['Functional test record']),
  extpwr: j('External power receptacle inspection', 'MM-M180-24', '24-41-01', 'Avionics', 1, 'Nose, right side'), wiring: j('Avionics bay wiring inspection', 'MM-M180-24', '24-51-02', 'Avionics', 2.5, 'Avionics bay', ['Inspection record']),
  blade: j('Propeller blade inspection', 'MM-T70-61', '61-11-01', 'Mechanical', 2, 'Propellers', ['Inspection record'], ['fh', 100, 'programme']),
  hub: j('Propeller hub lubrication', 'MM-T70-61', '61-12-02', 'Mechanical', 1.5, 'Propellers', [], ['fh', 200, 'programme']),
  scope: j('Engine borescope inspection', 'MM-T70-72', '72-30-01', 'Mechanical', 4, 'Engines', ['Inspection record'], ['fh', 800, 'bulletin']),
  mount: j('Engine mount bolt check', 'MM-T70-72', '72-01-03', 'Mechanical', 3, 'Engines', ['Torque record'], ['fc', 900, 'directive'], true),
  flap: j('Flap track inspection', 'MM-T70-27', '27-51-04', 'Mechanical', 2.5, 'Wings', ['Inspection record'], ['fc', 500, 'programme']),
  aileron: j('Aileron cable tension check', 'MM-T70-27', '27-11-02', 'Mechanical', 2, 'Wings', ['Measurement sheet'], ['days', 365, 'directive'], true),
  trim: j('Elevator trim functional test', 'MM-T70-27', '27-31-05', 'Mechanical', 1, 'Tail', ['Functional test record'], ['days', 180, 'programme']),
  tyre: j('Main gear tyre check', 'MM-T70-32', '32-41-02', 'Mechanical', 1, 'Main wheels', ['Measurement sheet'], ['fc', 200, 'customer']),
  deice: j('Propeller de-ice boot inspection', 'MM-T70-61', '61-21-03', 'Avionics', 1.5, 'Propellers', ['Measurement sheet']), spinner: j('Spinner inspection', 'MM-T70-61', '61-10-02', 'Mechanical', 1, 'Propellers'),
  filter: j('Engine oil filter replacement', 'MM-T70-72', '72-61-01', 'Mechanical', 1.5, 'Engines', ['Functional test record']), wash: j('Compressor wash', 'MM-T70-72', '72-05-02', 'Mechanical', 1.5, 'Engines'),
  rudder: j('Rudder hinge inspection', 'MM-T70-27', '27-21-03', 'Structures', 1.5, 'Tail', ['Inspection record']), stall: j('Stall warning test', 'MM-T70-27', '27-33-01', 'Avionics', 1, 'Left wing', ['Functional test record']),
  flapind: j('Flap position indicator test', 'MM-T70-27', '27-58-01', 'Avionics', 1, 'Flight deck', ['Functional test record']), elevator: j('Elevator hinge inspection', 'MM-T70-27', '27-30-02', 'Structures', 1.5, 'Tail', ['Measurement sheet']),
  door: j('Landing gear door inspection', 'MM-T70-32', '32-12-01', 'Structures', 1.5, 'Main gear bay'), strut: j('Nose gear strut servicing', 'MM-T70-32', '32-21-01', 'Mechanical', 1, 'Nose gear bay'),
};
export const M180_DUE = ['attach', 'brake', 'torque', 'steering', 'gearind', 'elight', 'vhf', 'battery'];
export const T70_DUE = ['blade', 'hub', 'scope', 'mount', 'flap', 'aileron', 'trim', 'tyre'];
