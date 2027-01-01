import APIbridge from '../../../../services/APIbridge';

export const workflowService = {
  getWorkflows: async (cabinetId) => {
    const response = await APIbridge.client.get(`/org/workflows/cabinet/${cabinetId}`, {
      params: { _t: Date.now() }
    });
    const resData = response?.data;
    if (Array.isArray(resData)) return resData;
    if (Array.isArray(resData?.data)) return resData.data;
    if (Array.isArray(resData?.workflows)) return resData.workflows;
    return [];
  },

  getOrgUsers: async () => {
    return await APIbridge.getOrgUsers().catch(() => []);
  },

  getOrgUsersStrict: async () => {
    return await APIbridge.getOrgUsers();
  },

  getCabinetPermissions: async (cabinetId) => {
    return await APIbridge.getCabinetPermissions(cabinetId).catch(() => []);
  },

  saveCabinetPermissions: async (cabinetId, permissions) => {
    return await APIbridge.saveCabinetPermissions(cabinetId, permissions);
  },

  saveWorkflow: async (wfId, payload) => {
    if (wfId) {
      return await APIbridge.client.put(`/org/workflows/${wfId}`, payload);
    } else {
      return await APIbridge.client.post('/org/workflows', payload);
    }
  },

  deleteWorkflow: async (id) => {
    return await APIbridge.client.delete(`/org/workflows/${id}`);
  },

  toggleWorkflowActive: async (id, currentActive) => {
    return await APIbridge.client.put(`/org/workflows/${id}`, { is_active: !currentActive });
  },

  reorderWorkflows: async (orders) => {
    return await APIbridge.client.post('/org/workflows/reorder', { orders });
  },

  simulateWorkflow: async (conditions, mockData) => {
    const response = await APIbridge.client.post('/org/workflows/simulate', { conditions, mockData });
    return response.data || { isMatch: false };
  },

  getEnabledCabinets: async () => {
    try {
      const response = await APIbridge.client.get('/org/workflows/enabled-cabinets');
      return response.data || [];
    } catch (e) {
      console.warn('Failed to fetch enabled cabinets for workflows:', e);
      return [];
    }
  },

  getCabinetTriggerOptions: async (cabinetId) => {
    try {
      if (!cabinetId || cabinetId === 'all') return [];
      const response = await APIbridge.client.get(`/org/workflows/cabinet/${cabinetId}/trigger-options`);
      return response.data || [];
    } catch (e) {
      console.warn(`Failed to fetch trigger options for cabinet ${cabinetId}:`, e);
      return [];
    }
  },

  manualTriggerWorkflow: async (docId) => {
    const response = await APIbridge.client.post(`/org/workflows/manual-trigger/${docId}`);
    return response.data;
  },

  resubmitWorkflow: async (runIdOrDocId) => {
    const response = await APIbridge.client.post(`/org/workflows/runs/${runIdOrDocId}/resubmit`);
    return response.data;
  }
};
