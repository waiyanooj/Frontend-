import { createContext, useContext } from "react";

export const StaffDetailsMutationContext = createContext(null);

export function useStaffDetailsMutation() {
  const value = useContext(StaffDetailsMutationContext);
  if (!value)
    throw new Error(
      "Staff details mutations require StaffDetailsMutationProvider.",
    );
  return value;
}
