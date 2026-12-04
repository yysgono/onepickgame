// Older deployments may expose the source IDs as a JSONB column.
function needsJsonArrayFilter(error) {
  return error?.code === '22P02' && /invalid input syntax for type jsonb?\b/i.test(error.message || '');
}

module.exports = { needsJsonArrayFilter };
