import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { equipmentApi } from '../api/equipmentApi.js';
import { equipmentRootKey } from './equipmentQueries.js';

function useInvalidatingMutation(operation) {
  const { withAccessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables) => withAccessToken(
      (accessToken, signal) => operation(variables, { accessToken, signal }),
    ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: equipmentRootKey }),
  });
}

export function useCreateEquipment() {
  return useInvalidatingMutation((values, options) => equipmentApi.createEquipment(values, options));
}

export function useUpdateEquipment() {
  return useInvalidatingMutation(({ equipmentId, values }, options) => (
    equipmentApi.updateEquipment(equipmentId, values, options)
  ));
}

export function useDeleteEquipment() {
  return useInvalidatingMutation(({ equipmentId }, options) => (
    equipmentApi.deleteEquipment(equipmentId, options)
  ));
}