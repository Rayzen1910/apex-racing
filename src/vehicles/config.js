// SI units. Arcade-leaning simulation values, not real F1 data.
export const CAR = {
  mass: 800, half: [0.6, 0.15, 2.2], wheelRadius: 0.33,
  axleZ: 1.7, trackX: 0.8, connectionY: 0.15,
  restLength: 0.22, travel: 0.15, stiffness: 90, compression: 5.7, relaxation: 8.5,
  gripFront: 2.1, gripRear: 2.3, rollInfluence: 0.25,
  power: 650e3, maxDrive: 9000, maxBrake: 30000, brakeMu: 1.6, handbrake: 6000, handbrakeMaxKmh: 30, brakeBiasFront: 0.58,
  drag: 0.9, rolling: 120, downforce: 2.2, aeroFront: 0.44,
  maxSteer: 0.38,
  // normalized units per second
  steerAttack: 4, steerAttackFast: 2.5, steerReturn: 6,
  throttleUp: 4, throttleDown: 8, brakeUp: 5, brakeDown: 10,
  steerLatG: 1.7,
  gearTopKmh: [90, 130, 165, 200, 235, 265, 295, 335], idleRpm: 4000, maxRpm: 12500, shiftTime: 0.08,
}
