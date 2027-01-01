import { CORE_FIELD_METADATA } from '../config/fieldMetadata';

export function getFieldMetadata(key) {
  if (!key) return {};
  
  // Normalize nested keys like assets.0.item_name -> item_name
  let leafKey = key;
  if (key.includes('.')) {
    leafKey = key.split('.').pop() || '';
  }
  
  return CORE_FIELD_METADATA[leafKey] || {};
}
