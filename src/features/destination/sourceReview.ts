// Sundhed.dk lists this line for the psychiatric emergency department.
// Do not substitute a public ward number for a prehospital contact.
export function hasConflictingContact(item: {
  hospitalCode: string;
  specialtyKey: string;
  id: string;
  phone: string;
}) {
  return item.hospitalCode === "BBH"
    && (item.id === "BBH_neuro" || item.specialtyKey === "neurology")
    && /^(?:45|0045)?38647360$/.test(item.phone.replace(/\D/g, ""));
}
