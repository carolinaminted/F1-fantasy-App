/**
 * A callable's request.data as an object to read fields from. The body is whatever the caller
 * sent: {"data":null} made `request.data.email` throw, and the caller got a 500 ([SEC-26]).
 */
const requestFields = (data) => (data && typeof data === 'object' && !Array.isArray(data) ? data : {});

module.exports = { requestFields };
