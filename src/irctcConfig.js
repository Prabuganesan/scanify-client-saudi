/**
 * IRCTC Invoice Extraction Configuration
 */

export const DESCRIPTION_OPTIONS = [
  'BUILDINGS',
  'BRIDGES, CULVERTS, BUNKERS',
  'ROADS',
  'PLANT & MACHINERY',
  'FURNITURE & FITTINGS',
  'MOTOR VEHICLE',
  'SHIPS',
  'AIRCRAFTS OR HELICOPTERS',
  'RAILWAY SIDINGS, LOCOMOTIVES, ROLLING STOCKS',
  'ROPEWAY STRUCTURES',
  'OFFICE EQUIPMENT',
  'COMPUTER',
  'LABORATORY EQUIPMENT',
  'ELECTRICAL INSTALLATIONS & EQUIPMENT',
  'HYDRAULIC WORKS, PIPELINE AND SLUICES'
];

export const LOCATION_ZONE_OPTIONS = [
  'ZO Chennai',
  'RO ERS',
  'RO SBC',
  'AO MAS',
  'AO MDU',
  'AO TVC',
  'AO TPJ',
  'AO SA',
  'AO SBC',
  'AO SC',
  'RNP Palur'
];

export const DEPARTMENT_CODE_OPTIONS = [
  '31104 – ASSET - PLANT & MACHINERY',
  '31105 – ASSET - AIR CONDITIONER',
  '31106 – ASSET - OFFICE EQUIPMENT',
  '31107 – ASSET - FURNITURE & FIXTURE',
  '31108 – ASSET - COMPUTER',
  '31117 – ASSET - ELECTRIC INSTALLATION'
];

export const ASSET_STATUS_OPTIONS = [
  'ACTIVE - IN USE',
  'ACTIVE - NOT IN USE',
  'INACTIVE - IN USE',
  'INACTIVE - NOT IN USE',
  'INACTIVE - DISPOSED / CONDEMNED'
];

// Predefined Useful Life Durations in Years (Standard accounting defaults, customizable)
export const USEFUL_LIFE_DURATIONS = {
  'Buildings': 30,
  'Bridges, Culverts, Bunkers': 30,
  'Roads': 10,
  'Plant & Machinery': 15,
  'Furniture & Fittings': 10,
  'Motor Vehicle': 8,
  'Ships': 15,
  'Aircrafts or Helicopters': 20,
  'Railway Sidings, Locomotives, Rolling Stocks': 15,
  'Ropeway Structures': 15,
  'Office Equipment': 5,
  'Computer': 3,
  'Laboratory Equipment': 10,
  'Electrical Installations & Equipment': 10,
  'Hydraulic Works, Pipeline and Sluices': 15
};
