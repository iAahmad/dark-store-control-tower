
import swaggerJsdoc from "swagger-jsdoc";

const options = {
  definition: {
    openapi: "3.0.0",

    info: {
      title: "Dark Store Control Tower API",
      version: "1.0.0",
      description:
        "API documentation for Dark Store Control Tower backend.",
    },

    servers: [
      {
        url: "http://localhost:5000/api/v1",
        description: "Development server",
      },
    ],

    tags: [
      {
        name: "Health",
        description: "Server health check APIs",
      },
      {
        name: "Orders",
        description: "Order management APIs",
      },
    ],

    components: {
      schemas: {
        OrderItem: {
          type: "object",
          properties: {
            id: {
              type: "string",
              format: "uuid",
            },
            orderId: {
              type: "string",
              format: "uuid",
            },
            productId: {
              type: "string",
              format: "uuid",
            },
            productName: {
              type: "string",
            },
            sku: {
              type: "string",
            },
            unit: {
              type: "string",
            },
            quantity: {
              type: "integer",
              example: 2,
            },
            unitPrice: {
              type: "string",
              example: "120.00",
            },
            totalPrice: {
              type: "string",
              example: "240.00",
            },
          },
        },

        Order: {
          type: "object",
          properties: {
            id: {
              type: "string",
              format: "uuid",
            },
            organizationId: {
              type: "string",
              format: "uuid",
            },
            storeId: {
              type: "string",
              format: "uuid",
            },
            orderNumber: {
              type: "string",
              example: "ORD-20261226-ABC12345",
            },
            status: {
              type: "string",
              enum: [
                "PENDING",
                "CONFIRMED",
                "ALLOCATED",
                "PACKING",
                "READY_FOR_PICKUP",
                "OUT_FOR_DELIVERY",
                "DELIVERED",
                "CANCELLED",
              ],
            },
            customerName: {
              type: "string",
              example: "Rahul Kumar",
            },
            customerPhone: {
              type: "string",
              example: "9876543210",
            },
            deliveryAddress: {
              type: "string",
              example: "Patna, Bihar",
            },
            deliveryLatitude: {
              type: "number",
              nullable: true,
            },
            deliveryLongitude: {
              type: "number",
              nullable: true,
            },
            subtotal: {
              type: "string",
              example: "240.00",
            },
            deliveryFee: {
              type: "string",
              example: "20.00",
            },
            discount: {
              type: "string",
              example: "0.00",
            },
            total: {
              type: "string",
              example: "260.00",
            },
            items: {
              type: "array",
              items: {
                $ref: "#/components/schemas/OrderItem",
              },
            },
            store: {
              type: "object",
              properties: {
                id: {
                  type: "string",
                  format: "uuid",
                },
                name: {
                  type: "string",
                },
                code: {
                  type: "string",
                },
              },
            },
          },
        },

        CreateOrderRequest: {
          type: "object",
          required: [
            "organizationId",
            "storeId",
            "customerName",
            "customerPhone",
            "deliveryAddress",
            "items",
          ],
          properties: {
            organizationId: {
              type: "string",
              format: "uuid",
            },
            storeId: {
              type: "string",
              format: "uuid",
            },
            customerName: {
              type: "string",
              example: "Rahul Kumar",
            },
            customerPhone: {
              type: "string",
              example: "9876543210",
            },
            deliveryAddress: {
              type: "string",
              example: "Patna, Bihar",
            },
            deliveryLatitude: {
              type: "number",
              example: 25.5941,
            },
            deliveryLongitude: {
              type: "number",
              example: 85.1376,
            },
            deliveryFee: {
              type: "number",
              example: 20,
              default: 0,
            },
            discount: {
              type: "number",
              example: 0,
              default: 0,
            },
            items: {
              type: "array",
              minItems: 1,
              maxItems: 50,
              items: {
                type: "object",
                required: ["productId", "quantity"],
                properties: {
                  productId: {
                    type: "string",
                    format: "uuid",
                  },
                  quantity: {
                    type: "integer",
                    minimum: 1,
                    example: 2,
                  },
                },
              },
            },
          },
        },
      },
    },
  },

  apis: ["./src/modules/**/*.js"],
};

export const swaggerSpec = swaggerJsdoc(options);
